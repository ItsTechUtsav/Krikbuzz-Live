const { MATCH_CONFIG } = require("../config/cricket.config");

// Get verified innings statistics from stored balls
async function getInningsStats(client, inningsId) {
  const [totals, legalBalls] = await Promise.all([
    client.ball.aggregate({
      where: { inningsId },
      _sum: {
        totalRuns: true,
        wickets: true,
      },
    }),

    client.ball.count({
      where: {
        inningsId,
        isLegal: true,
      },
    }),
  ]);

  return {
    runs: totals._sum.totalRuns || 0,
    wickets: totals._sum.wickets || 0,
    legalBalls,
  };
}

// Check whether an innings should end
function isInningsComplete(stats, target = null) {
  const maxBalls =
    MATCH_CONFIG.oversPerInnings *
    MATCH_CONFIG.ballsPerOver;

  return (
    stats.legalBalls >= maxBalls ||
    stats.wickets >= MATCH_CONFIG.maxWickets ||
    (target !== null && stats.runs >= target)
  );
}

// Calculate the match result after both innings
function calculateMatchResult(
  firstInnings,
  secondInnings,
  firstStats,
  secondStats
) {
  if (secondStats.runs > firstStats.runs) {
    return {
      winner: secondInnings.battingTeam,
      resultType: "WICKETS",
      margin:
        MATCH_CONFIG.maxWickets - secondStats.wickets,
    };
  }

  if (firstStats.runs > secondStats.runs) {
    return {
      winner: firstInnings.battingTeam,
      resultType: "RUNS",
      margin: firstStats.runs - secondStats.runs,
    };
  }

  return {
    winner: null,
    resultType: "TIE",
    margin: 0,
  };
}

// Initialize a new innings and its first prediction window
async function createInnings(tx, match, inningsNumber) {
  const innings = await tx.innings.create({
    data: {
      matchId: match.id,
      cycleNumber: match.cycleNumber,
      inningsNumber,
      battingTeam:
        inningsNumber === 1 ? match.teamA : match.teamB,
      bowlingTeam:
        inningsNumber === 1 ? match.teamB : match.teamA,
      status: "IN_PROGRESS",
    },
  });

  // Open predictions before the first delivery
  await tx.overState.create({
    data: {
      inningsId: innings.id,
      overNumber: 0,
      status: "OPEN",
    },
  });

  return innings;
}

// Calculate the target for the second innings
async function getChaseTarget(client, match, innings) {
  if (innings.inningsNumber !== 2) {
    return null;
  }

  const firstInnings = await client.innings.findUnique({
    where: {
      matchId_cycleNumber_inningsNumber: {
        matchId: match.id,
        cycleNumber: match.cycleNumber,
        inningsNumber: 1,
      },
    },
  });

  if (!firstInnings || firstInnings.status !== "COMPLETED") {
    throw new Error("Completed first innings not found");
  }

  const stats = await getInningsStats(
    client,
    firstInnings.id
  );

  return stats.runs + 1;
}

// Complete an innings and close unused prediction windows
async function completeInnings(tx, inningsId) {
  // Cancel upcoming overs that were never played
  await tx.overState.updateMany({
    where: {
      inningsId,
      status: "OPEN",
    },
    data: {
      status: "CANCELLED",
      completedAt: new Date(),
    },
  });

  // Mark the innings as completed
  return tx.innings.update({
    where: {
      id: inningsId,
    },
    data: {
      status: "COMPLETED",
    },
  });
}

// Start the second innings of the current match cycle
async function startSecondInnings(tx, match) {
  if (match.currentInnings !== 1) {
    throw new Error("First innings is not current");
  }

  const firstInnings = await tx.innings.findUnique({
    where: {
      matchId_cycleNumber_inningsNumber: {
        matchId: match.id,
        cycleNumber: match.cycleNumber,
        inningsNumber: 1,
      },
    },
  });

  if (!firstInnings || firstInnings.status !== "COMPLETED") {
    throw new Error("First innings must be completed");
  }

  const updatedMatch = await tx.match.update({
    where: {
      id: match.id,
    },
    data: {
      currentInnings: 2,
    },
  });

  const innings = await createInnings(
    tx,
    updatedMatch,
    2
  );

  return innings;
}

// Start a fresh T10 match cycle
async function startNextCycle(tx, match) {
  const activeInnings = await tx.innings.count({
    where: {
      matchId: match.id,
      status: "IN_PROGRESS",
    },
  });

  if (activeInnings > 0) {
    throw new Error("Active innings must be completed first");
  }

  const updatedMatch = await tx.match.update({
    where: {
      id: match.id,
    },
    data: {
      cycleNumber: {
        increment: 1,
      },
      currentInnings: 1,
      status: "LIVE",
    },
  });

  const innings = await createInnings(
    tx,
    updatedMatch,
    1
  );

  return {
    match: updatedMatch,
    innings,
  };
}

module.exports = {
  getInningsStats,
  isInningsComplete,
  calculateMatchResult,
  createInnings,
  getChaseTarget,
  completeInnings,
  startSecondInnings,
  startNextCycle,
};