
const prisma = require("../config/database");
const { scoreCompletedOver } = require("./prediction.service");

// Get the next sequence number for a match
async function getNextSequence(matchId, client = prisma) {
  const lastBall = await client.ball.findFirst({
    where: { matchId },
    orderBy: { seq: "desc" },
    select: { seq: true },
  });

  return lastBall ? lastBall.seq + 1 : 1;
}

// Create and save a new ball
async function createBall(matchId, ballData) {
  return prisma.$transaction(async (tx) => {
    const innings = await tx.innings.findFirst({
      where: {
        matchId,
        status: "IN_PROGRESS",
      },
    });

    if (!innings) {
      throw new Error("No active innings found");
    }

    const legalBalls = await tx.ball.count({
      where: {
        inningsId: innings.id,
        isLegal: true,
      },
    });

    const overNumber = Math.floor(legalBalls / 6);
    const seq = await getNextSequence(matchId, tx);

    // Create the next over state if it does not exist
    await tx.overState.upsert({
      where: {
        inningsId_overNumber: {
          inningsId: innings.id,
          overNumber,
        },
      },
      update: {},
      create: {
        inningsId: innings.id,
        overNumber,
        status: "OPEN",
      },
    });

    // Lock predictions before the first delivery
        // Lock predictions before the first delivery
    const lockedRows = await tx.$queryRaw`
      SELECT "id", "status"
      FROM "OverState"
      WHERE "inningsId" = ${innings.id}::uuid
        AND "overNumber" = ${overNumber}
      FOR UPDATE
    `;

    const currentState = lockedRows[0];

    if (!currentState) {
      throw new Error("Current over state not found");
    }

    if (currentState.status === "OPEN") {
      await tx.overState.update({
        where: {
          id: currentState.id,
        },
        data: {
          status: "LOCKED",
          lockedAt: new Date(),
        },
      });
    } else if (currentState.status !== "LOCKED") {
      throw new Error("Current over is not available for delivery");
    }

    const overState = await tx.overState.findUnique({
      where: {
        inningsId_overNumber: {
          inningsId: innings.id,
          overNumber,
        },
      },
    });

    if (!overState || overState.status !== "LOCKED") {
      throw new Error("Current over is not available for delivery");
    }

    const ball = await tx.ball.create({
      data: {
        matchId,
        inningsId: innings.id,
        seq,
        overNumber,
        ...ballData,
      },
    });

    // Wides and other illegal deliveries do not complete an over
    if (ball.isLegal) {
      const legalBallsInOver = await tx.ball.count({
        where: {
          inningsId: innings.id,
          overNumber,
          isLegal: true,
        },
      });

      if (legalBallsInOver === 6) {
        // Calculate and save prediction points
        const scoringResult = await scoreCompletedOver(
          tx,
          innings.id,
          overNumber
        );

        // Complete the current over
        await tx.overState.update({
          where: {
            id: overState.id,
          },
          data: {
            status: "COMPLETED",
            completedAt: new Date(),
          },
        });

        // Open the next prediction window
        await tx.overState.upsert({
          where: {
            inningsId_overNumber: {
              inningsId: innings.id,
              overNumber: overNumber + 1,
            },
          },
          update: {},
          create: {
            inningsId: innings.id,
            overNumber: overNumber + 1,
            status: "OPEN",
          },
        });

        console.log("Over completed and predictions scored:", scoringResult);
      }
    }

    return ball;
  });
}

module.exports = {
  getNextSequence,
  createBall,
};
