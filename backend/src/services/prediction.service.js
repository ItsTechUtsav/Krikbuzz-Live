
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

const MAX_TRANSACTION_ATTEMPTS = 3;

// Small delay before retrying a transaction
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Submit one prediction for an over
async function submitPrediction(
  userId,
  matchSlug,
  inningsNumber,
  overNumber,
  bucket
) {
  // Validate prediction input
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

  // Capture the intended match cycle before retrying
  const initialMatch = await findMatchByIdOrSlug(matchSlug);

  if (!initialMatch) {
    throw createError("Match not found", 404);
  }

  const expectedCycleNumber = initialMatch.cycleNumber;

  // Retry temporary transaction conflicts
  for (
    let attempt = 1;
    attempt <= MAX_TRANSACTION_ATTEMPTS;
    attempt++
  ) {
    try {
      return await prisma.$transaction(async (tx) => {
        // Acquire the Match lock first, just like the simulator
        const lockedMatches = await tx.$queryRaw`
          SELECT "id"
          FROM "Match"
          WHERE "id" = ${initialMatch.id}::uuid
          FOR UPDATE
        `;

        if (lockedMatches.length === 0) {
          throw createError("Match not found", 404);
        }

        // Read the latest match state after acquiring the lock
        const match = await tx.match.findUnique({
          where: {
            id: initialMatch.id,
          },
        });

        if (!match) {
          throw createError("Match not found", 404);
        }

        // Prevent a retry from submitting into another cycle
        if (match.cycleNumber !== expectedCycleNumber) {
          throw createError(
            "Match cycle has changed. Please refresh and try again",
            409
          );
        }

        if (match.status !== "LIVE") {
          throw createError("Match is not live", 409);
        }

        // Find the requested active innings
        const innings = await tx.innings.findFirst({
          where: {
            matchId: match.id,
            cycleNumber: match.cycleNumber,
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

        // Acquire the OverState lock after the Match lock
        const lockedRows = await tx.$queryRaw`
          SELECT "id"
          FROM "OverState"
          WHERE "inningsId" = ${innings.id}::uuid
            AND "overNumber" = ${overNumber}
          FOR UPDATE
        `;

        if (lockedRows.length === 0) {
          throw createError(
            "Predictions are closed for this over",
            409
          );
        }

        // Validate the prediction window after locking
        const overState = await tx.overState.findUnique({
          where: {
            inningsId_overNumber: {
              inningsId: innings.id,
              overNumber,
            },
          },
        });

        if (!overState || overState.status !== "OPEN") {
          throw createError(
            "Predictions are closed for this over",
            409
          );
        }

        // Save one prediction per user per over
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
      // Preserve duplicate prediction protection
      if (error.code === "P2002") {
        throw createError(
          "You have already predicted for this over",
          409
        );
      }

      // Retry temporary write conflicts or deadlocks
      if (error.code === "P2034") {
        if (attempt === MAX_TRANSACTION_ATTEMPTS) {
          console.error(
            "Prediction transaction retry limit exceeded:",
            error
          );

          throw createError(
            "Prediction service is temporarily busy. Please try again",
            503
          );
        }

        console.warn(
          `Prediction transaction conflict. Retrying (${attempt}/${MAX_TRANSACTION_ATTEMPTS})`
        );

        // Short incremental delay with random jitter
        const delay =
          attempt * 100 + Math.floor(Math.random() * 50);

        await sleep(delay);
        continue;
      }

      // Preserve all other validation and application errors
      throw error;
    }
  }
}

// Calculate and save prediction points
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

  // Include all runs, including extras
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

  // Determine the actual run bucket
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

  // Retrieve predictions for this exact innings and over
  const predictions = await tx.prediction.findMany({
    where: {
      inningsId,
      overNumber,
    },
  });

  // Award points using the original scoring rules
  for (const prediction of predictions) {
    const predictedIndex = bucketOrder.indexOf(
      prediction.bucket
    );

    const points =
      predictedIndex === actualIndex
        ? 10
        : Math.abs(predictedIndex - actualIndex) === 1
          ? 3
          : 0;

    await tx.prediction.update({
      where: {
        id: prediction.id,
      },
      data: {
        points,
      },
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
