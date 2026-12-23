
const prisma = require("../config/database");
const { findMatchByIdOrSlug } = require("./match.service");

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

const allowedBuckets = ["0-5", "6-10", "11+"];

const bucketMap = {
  "0-5": "ZERO_TO_FIVE",
  "6-10": "SIX_TO_TEN",
  "11+": "ELEVEN_PLUS",
};

// Submit one prediction for an over
async function submitPrediction(
  userId,
  matchSlug,
  inningsNumber,
  overNumber,
  bucket
) {
  if (
    !Number.isInteger(inningsNumber) ||
    inningsNumber < 1 ||
    !Number.isInteger(overNumber) ||
    overNumber < 0
  ) {
    throw createError("Invalid innings or over number", 400);
  }

  if (!allowedBuckets.includes(bucket)) {
    throw createError("Invalid prediction bucket", 400);
  }

  try {
    return await prisma.$transaction(async (tx) => {
      const match = await findMatchByIdOrSlug(matchSlug, tx);

      if (!match) {
        throw createError("Match not found", 404);
      }

      const innings = await tx.innings.findFirst({
        where: {
          matchId: match.id,
          inningsNumber,
          status: "IN_PROGRESS",
        },
        select: {
          id: true,
          matchId: true,
        },
      });

      if (!innings) {
        throw createError("Active innings not found", 404);
      }

      // Lock the over row so prediction and first delivery
      // cannot pass each other at the same time.
      const lockedRows = await tx.$queryRaw`
        SELECT "id"
        FROM "OverState"
        WHERE "inningsId" = ${innings.id}::uuid
          AND "overNumber" = ${overNumber}
        FOR UPDATE
      `;

      if (lockedRows.length === 0) {
        throw createError("Predictions are closed for this over", 409);
      }

      const overState = await tx.overState.findUnique({
        where: {
          inningsId_overNumber: {
            inningsId: innings.id,
            overNumber,
          },
        },
      });

      if (!overState || overState.status !== "OPEN") {
        throw createError("Predictions are closed for this over", 409);
      }

      return await tx.prediction.create({
        data: {
          userId,
          matchId: innings.matchId,
          inningsId: innings.id,
          overNumber,
          bucket: bucketMap[bucket],
        },
        select: {
          id: true,
          inningsId: true,
          overNumber: true,
          bucket: true,
          createdAt: true,
        },
      });
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw createError("You have already predicted for this over", 409);
    }

    throw error;
  }
}

async function scoreCompletedOver(tx, inningsId, overNumber) {
  const overState = await tx.overState.findUnique({
    where: {
      inningsId_overNumber: {
        inningsId,
        overNumber,
      },
    },
  });

  if (!overState || overState.status !== "LOCKED") {
    throw createError("Over must be locked before scoring", 409);
  }

  const balls = await tx.ball.findMany({
    where: {
      inningsId,
      overNumber,
    },
    select: {
      totalRuns: true,
    },
  });

  const totalRuns = balls.reduce(
    (sum, ball) => sum + ball.totalRuns,
    0
  );

  const actualBucket =
    totalRuns <= 5
      ? "ZERO_TO_FIVE"
      : totalRuns <= 10
        ? "SIX_TO_TEN"
        : "ELEVEN_PLUS";

  const bucketOrder = [
    "ZERO_TO_FIVE",
    "SIX_TO_TEN",
    "ELEVEN_PLUS",
  ];

  const actualIndex = bucketOrder.indexOf(actualBucket);

  const predictions = await tx.prediction.findMany({
    where: {
      inningsId,
      overNumber,
    },
  });

  for (const prediction of predictions) {
    const predictedIndex = bucketOrder.indexOf(prediction.bucket);

    const points =
      predictedIndex === actualIndex
        ? 10
        : Math.abs(predictedIndex - actualIndex) === 1
          ? 3
          : 0;

    await tx.prediction.update({
      where: { id: prediction.id },
      data: { points },
    });
  }

  return {
    totalRuns,
    actualBucket,
    predictionsScored: predictions.length,
  };
}

module.exports = {
  submitPrediction,
  scoreCompletedOver,
};
