const prisma = require("../config/database");
const { scoreCompletedOver } = require("./prediction.service");
const { MATCH_CONFIG } = require("../config/cricket.config");

const {
  getOpeningBatters,
  rotateBatters,
  getBowler,
} = require("./playerRotation.service");

const {
  isInningsComplete,
  calculateMatchResult,
  getChaseTarget,
  completeInnings,
  startSecondInnings,
  startNextCycle,
} = require("./matchLifecycle.service");

// Get the next sequence number for a match
async function getNextSequence(matchId, client = prisma) {
  const lastBall = await client.ball.findFirst({
    where: { matchId },
    orderBy: { seq: "desc" },
    select: { seq: true },
  });

  return lastBall ? lastBall.seq + 1 : 1;
}

// Calculate innings statistics and batting state together
async function getDeliveryState(tx, innings) {
  const balls = await tx.ball.findMany({
    where: {
      inningsId: innings.id,
    },
    orderBy: {
      seq: "asc",
    },
    select: {
      batterRuns: true,
      totalRuns: true,
      wickets: true,
      isLegal: true,
    },
  });

  const stats = {
    runs: 0,
    wickets: 0,
    legalBalls: 0,
  };

  let playerState = {
    ...getOpeningBatters(innings.battingTeam),
    nextBatterIndex: 2,
  };

  for (const ball of balls) {
    stats.runs += ball.totalRuns;
    stats.wickets += ball.wickets;

    if (ball.isLegal) {
      stats.legalBalls += 1;
    }

    playerState = rotateBatters(
      playerState,
      ball,
      innings.battingTeam,
      stats.legalBalls,
    );
  }

  return {
    stats,
    playerState,
    overNumber: Math.floor(stats.legalBalls / MATCH_CONFIG.ballsPerOver),
  };
}

// Create and save a new ball
async function createBall(matchId, ballData) {
  return prisma.$transaction(
    async (tx) => {
      // Lock and retrieve the match in a single query
      const lockedMatches = await tx.$queryRaw`
      SELECT "id", "teamA", "teamB", "status",
             "currentInnings", "cycleNumber"
      FROM "Match"
      WHERE "id" = ${matchId}::uuid
      FOR UPDATE
    `;

      const match = lockedMatches[0];

      if (!match) {
        throw new Error("Match not found");
      }

      if (match.status !== "LIVE") {
        throw new Error("Match is not live");
      }

      // Find the active innings of the current cycle
      const innings = await tx.innings.findFirst({
        where: {
          matchId,
          cycleNumber: match.cycleNumber,
          inningsNumber: match.currentInnings,
          status: "IN_PROGRESS",
        },
      });

      if (!innings) {
        throw new Error("No active innings found");
      }

      // Retrieve statistics and player state together
      const {
        stats: inningsStats,
        playerState,
        overNumber,
      } = await getDeliveryState(tx, innings);

      const target = await getChaseTarget(tx, match, innings);

      if (isInningsComplete(inningsStats, target)) {
        throw new Error("Current innings is already complete");
      }

      const bowlerName = getBowler(innings.bowlingTeam, overNumber);

      if (!playerState.batterName || !playerState.nonStrikerName) {
        throw new Error("No valid batting pair available");
      }

      // Preserve continuous sequence numbers
      const seq = await getNextSequence(matchId, tx);

      const nextOverNumber = overNumber + 1;

      // Read and lock current and upcoming over states together
      const overStates = await tx.$queryRaw`
      SELECT "id", "status", "overNumber"
      FROM "OverState"
      WHERE "inningsId" = ${innings.id}::uuid
        AND "overNumber" IN (
          ${overNumber},
          ${nextOverNumber}
        )
      ORDER BY "overNumber"
      FOR UPDATE
    `;

      let currentState = overStates.find(
        (state) => state.overNumber === overNumber,
      );

      const nextState = overStates.find(
        (state) => state.overNumber === nextOverNumber,
      );

      // Create the current over only if it does not exist
      if (!currentState) {
        currentState = await tx.overState.create({
          data: {
            inningsId: innings.id,
            overNumber,
            status: "LOCKED",
            lockedAt: new Date(),
          },
        });
      } else if (currentState.status === "OPEN") {
        // Close predictions before the first delivery
        currentState = await tx.overState.update({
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

      // Select a dismissal type when a wicket falls
      const dismissalTypes = ["BOWLED", "CAUGHT", "LBW"];

      const dismissalType =
        ballData.wickets > 0
          ? dismissalTypes[Math.floor(Math.random() * dismissalTypes.length)]
          : null;

      // Save the delivery
      const ball = await tx.ball.create({
        data: {
          matchId,
          inningsId: innings.id,
          seq,
          overNumber,

          batterRuns: ballData.batterRuns,
          extraRuns: ballData.extraRuns,
          totalRuns: ballData.totalRuns,
          extraType: ballData.extraType || null,
          wickets: ballData.wickets,
          isLegal: ballData.isLegal,

          batterName: playerState.batterName,
          nonStrikerName: playerState.nonStrikerName,
          bowlerName,

          dismissedPlayer: ballData.wickets > 0 ? playerState.batterName : null,

          dismissalType,
        },
      });

      // Calculate the updated innings situation
      const updatedStats = {
        runs: inningsStats.runs + ball.totalRuns,
        wickets: inningsStats.wickets + ball.wickets,
        legalBalls: inningsStats.legalBalls + (ball.isLegal ? 1 : 0),
      };

      const inningsCompleted = isInningsComplete(updatedStats, target);

      const overCompleted =
        ball.isLegal &&
        updatedStats.legalBalls % MATCH_CONFIG.ballsPerOver === 0;

      // Create the upcoming prediction window only once
      if (
        !inningsCompleted &&
        nextOverNumber < MATCH_CONFIG.oversPerInnings &&
        !nextState
      ) {
        await tx.overState.create({
          data: {
            inningsId: innings.id,
            overNumber: nextOverNumber,
            status: "OPEN",
          },
        });
      }

      // Score predictions when the over or innings ends
      if (overCompleted || inningsCompleted) {
        const scoringResult = await scoreCompletedOver(
          tx,
          innings.id,
          overNumber,
        );

        await tx.overState.update({
          where: {
            id: currentState.id,
          },
          data: {
            status: "COMPLETED",
            completedAt: new Date(),
          },
        });

        console.log("Over completed and predictions scored:", scoringResult);
      }

      // Handle innings and match lifecycle transitions
      if (inningsCompleted) {
        await completeInnings(tx, innings.id);

        if (innings.inningsNumber === 1) {
          await startSecondInnings(tx, match);
        } else {
          // The chase target is first innings runs + 1
          const firstStats = {
            runs: target - 1,
          };

          const firstInnings = {
            battingTeam: match.teamA,
          };

          const result = calculateMatchResult(
            firstInnings,
            innings,
            firstStats,
            updatedStats,
          );

          console.log("Match cycle completed:", {
            cycleNumber: match.cycleNumber,
            ...result,
          });

          await startNextCycle(tx, match);
        }
      }

      return {
        ...ball,
        inningsNumber: innings.inningsNumber,
        cycleNumber: innings.cycleNumber,
        battingTeam: innings.battingTeam,
        bowlingTeam: innings.bowlingTeam,
        commentary: null,
        inningsCompleted,
      };
    },
    {
      maxWait: 10000,
      timeout: 15000,
    },
  );
}

module.exports = {
  getNextSequence,
  createBall,
};
