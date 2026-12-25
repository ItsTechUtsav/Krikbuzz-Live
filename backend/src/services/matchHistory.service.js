const prisma = require("../config/database");
const {
  calculateMatchResult,
} = require("./matchLifecycle.service");

const {
  findMatchByIdOrSlug,
} = require("./match.service");

// Create an application error
function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Calculate innings statistics from stored deliveries
function summarizeInnings(innings) {
  const stats = innings.balls.reduce(
    (result, ball) => {
      result.runs += ball.totalRuns;
      result.wickets += ball.wickets;

      if (ball.isLegal) {
        result.legalBalls += 1;
      }

      return result;
    },
    {
      runs: 0,
      wickets: 0,
      legalBalls: 0,
    }
  );

  return {
    id: innings.id,
    inningsNumber: innings.inningsNumber,
    cycleNumber: innings.cycleNumber,
    battingTeam: innings.battingTeam,
    bowlingTeam: innings.bowlingTeam,
    status: innings.status,
    ...stats,
    overs: `${Math.floor(stats.legalBalls / 6)}.${
      stats.legalBalls % 6
    }`,
    runRate:
      stats.legalBalls > 0
        ? Number(
            (
              (stats.runs * 6) /
              stats.legalBalls
            ).toFixed(2)
          )
        : 0,
  };
}

// Get completed match cycles with pagination
async function getMatchHistory(matchIdentifier, before = null) {
  const match = await findMatchByIdOrSlug(
    matchIdentifier
  );

  if (!match) {
    throw createError("Match not found", 404);
  }

  if (
    before !== null &&
    (!Number.isSafeInteger(before) || before < 1)
  ) {
    throw createError("Invalid history cursor", 400);
  }

  // Only include completed cycles before the active cycle
  const upperLimit = Math.min(
    before ?? match.cycleNumber,
    match.cycleNumber
  );

  const completedSecondInnings =
    await prisma.innings.findMany({
      where: {
        matchId: match.id,
        inningsNumber: 2,
        status: "COMPLETED",
        cycleNumber: {
          lt: upperLimit,
        },
      },
      orderBy: {
        cycleNumber: "desc",
      },
      take: 11,
      select: {
        cycleNumber: true,
      },
    });

  const hasMore = completedSecondInnings.length > 10;

  const cycleNumbers = completedSecondInnings
    .slice(0, 10)
    .map((innings) => innings.cycleNumber);

  const inningsList = await prisma.innings.findMany({
    where: {
      matchId: match.id,
      cycleNumber: {
        in: cycleNumbers,
      },
      status: "COMPLETED",
    },
    include: {
      balls: {
        select: {
          totalRuns: true,
          wickets: true,
          isLegal: true,
        },
      },
    },
    orderBy: {
      inningsNumber: "asc",
    },
  });

  const history = [];

  for (const cycleNumber of cycleNumbers) {
    const innings = inningsList.filter(
      (item) => item.cycleNumber === cycleNumber
    );

    const first = innings.find(
      (item) => item.inningsNumber === 1
    );

    const second = innings.find(
      (item) => item.inningsNumber === 2
    );

    if (!first || !second) {
      continue;
    }

    const firstStats = summarizeInnings(first);
    const secondStats = summarizeInnings(second);

    const result = calculateMatchResult(
      first,
      second,
      firstStats,
      secondStats
    );

    history.push({
      cycleNumber,
      teamA: match.teamA,
      teamB: match.teamB,
      status: "COMPLETED",
      innings: [firstStats, secondStats],
      result,
    });
  }

  return {
    history,
    nextCursor: hasMore
      ? cycleNumbers[cycleNumbers.length - 1]
      : null,
  };
}

// Get detailed scorecard for a selected match cycle
async function getMatchHistoryDetails(
  matchIdentifier,
  cycleNumber
) {
  if (
    !Number.isSafeInteger(cycleNumber) ||
    cycleNumber < 1
  ) {
    throw createError("Invalid match cycle", 400);
  }

  const match = await findMatchByIdOrSlug(
    matchIdentifier
  );

  if (!match) {
    throw createError("Match not found", 404);
  }

  if (cycleNumber >= match.cycleNumber) {
    throw createError(
      "Completed match cycle not found",
      404
    );
  }

  const innings = await prisma.innings.findMany({
    where: {
      matchId: match.id,
      cycleNumber,
      status: "COMPLETED",
    },
    include: {
      balls: {
        orderBy: {
          seq: "asc",
        },
      },
    },
    orderBy: {
      inningsNumber: "asc",
    },
  });

  const first = innings.find(
    (item) => item.inningsNumber === 1
  );

  const second = innings.find(
    (item) => item.inningsNumber === 2
  );

  if (!first || !second) {
    throw createError(
      "Completed match cycle not found",
      404
    );
  }

  const firstStats = summarizeInnings(first);
  const secondStats = summarizeInnings(second);

  const result = calculateMatchResult(
    first,
    second,
    firstStats,
    secondStats
  );

  return {
    cycleNumber,
    teamA: match.teamA,
    teamB: match.teamB,
    status: "COMPLETED",
    result,
    innings: [
      {
        ...firstStats,
        balls: first.balls,
      },
      {
        ...secondStats,
        balls: second.balls,
      },
    ],
  };
}

module.exports = {
  getMatchHistory,
  getMatchHistoryDetails,
};