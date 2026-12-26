const prisma = require("../config/database");
const { findMatchByIdOrSlug } = require("./match.service");
const { MATCH_CONFIG } = require("../config/cricket.config");

// Convert legal deliveries into cricket overs
function formatOvers(legalBalls) {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

// Calculate statistics using actual innings deliveries
function calculateInningsStats(balls) {
  const stats = {
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    deliveries: balls.length,
    fours: 0,
    sixes: 0,
    dotBalls: 0,
    extras: 0,
    wides: 0,
    noBalls: 0,
  };

  for (const ball of balls) {
    stats.runs += ball.totalRuns;
    stats.wickets += ball.wickets;
    stats.extras += ball.extraRuns;

    if (ball.isLegal) {
      stats.legalBalls += 1;

      if (ball.totalRuns === 0) {
        stats.dotBalls += 1;
      }
    }

    if (ball.batterRuns === 4) {
      stats.fours += 1;
    }

    if (ball.batterRuns === 6) {
      stats.sixes += 1;
    }

    if (ball.extraType === "WIDE") {
      stats.wides += ball.extraRuns;
    }

    if (ball.extraType === "NO_BALL") {
      stats.noBalls += 1;
    }
  }

  return {
    ...stats,
    overs: formatOvers(stats.legalBalls),
    runRate:
      stats.legalBalls > 0
        ? Number(
            ((stats.runs * 6) / stats.legalBalls).toFixed(2)
          )
        : 0,
  };
}
// Calculate individual batting statistics
function calculateBattingStats(balls) {
  const batters = new Map();

  function getBatter(name) {
    if (!batters.has(name)) {
      batters.set(name, {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        dismissed: false,
        dismissalType: null,
        dismissedBy: null,
      });
    }

    return batters.get(name);
  }

  for (const ball of balls) {
    if (ball.nonStrikerName) {
      getBatter(ball.nonStrikerName);
    }

    if (ball.batterName) {
      const batter = getBatter(ball.batterName);

      batter.runs += ball.batterRuns;

      if (ball.extraType !== "WIDE") {
        batter.balls += 1;
      }

      if (ball.batterRuns === 4) {
        batter.fours += 1;
      }

      if (ball.batterRuns === 6) {
        batter.sixes += 1;
      }
    }

    if (ball.wickets > 0 && ball.dismissedPlayer) {
      const dismissed = getBatter(ball.dismissedPlayer);

      dismissed.dismissed = true;
      dismissed.dismissalType = ball.dismissalType;

      if (
        ["BOWLED", "CAUGHT", "LBW", "STUMPED", "HIT_WICKET"]
          .includes(ball.dismissalType)
      ) {
        dismissed.dismissedBy = ball.bowlerName;
      }
    }
  }

  return Array.from(batters.values()).map((batter) => ({
    ...batter,
    strikeRate:
      batter.balls > 0
        ? Number(
            ((batter.runs * 100) / batter.balls).toFixed(2)
          )
        : 0,
  }));
}

// Calculate individual bowling statistics
function calculateBowlingStats(balls) {
  const bowlers = new Map();

  const bowlerDismissals = new Set([
    "BOWLED",
    "CAUGHT",
    "LBW",
    "STUMPED",
    "HIT_WICKET",
  ]);

  for (const ball of balls) {
    if (!ball.bowlerName) {
      continue;
    }

    if (!bowlers.has(ball.bowlerName)) {
      bowlers.set(ball.bowlerName, {
        name: ball.bowlerName,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        dotBalls: 0,
        fours: 0,
        sixes: 0,
        wides: 0,
        noBalls: 0,
      });
    }

    const bowler = bowlers.get(ball.bowlerName);

    bowler.runs += ball.batterRuns;

    if (ball.isLegal) {
      bowler.legalBalls += 1;

      if (ball.totalRuns === 0) {
        bowler.dotBalls += 1;
      }
    }

    if (ball.extraType === "WIDE") {
      bowler.wides += ball.extraRuns;
      bowler.runs += ball.extraRuns;
    }

    if (ball.extraType === "NO_BALL") {
      bowler.noBalls += 1;
      bowler.runs += ball.extraRuns;
    }

    if (ball.batterRuns === 4) {
      bowler.fours += 1;
    }

    if (ball.batterRuns === 6) {
      bowler.sixes += 1;
    }

    if (
      ball.wickets > 0 &&
      bowlerDismissals.has(ball.dismissalType)
    ) {
      bowler.wickets += ball.wickets;
    }
  }

  return Array.from(bowlers.values()).map((bowler) => ({
    ...bowler,
    overs: formatOvers(bowler.legalBalls),
    economy:
      bowler.legalBalls > 0
        ? Number(
            ((bowler.runs * 6) / bowler.legalBalls).toFixed(2)
          )
        : null,
  }));
}
// Calculate over-by-over statistics
function calculateOverStats(balls) {
  const overs = new Map();

  for (const ball of balls) {
    const overNumber = ball.overNumber;

    if (!overs.has(overNumber)) {
      overs.set(overNumber, {
        overNumber,
        displayOver: overNumber + 1,
        bowlerName: ball.bowlerName,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        deliveries: 0,
        fours: 0,
        sixes: 0,
        extras: 0,
        dotBalls: 0,
      });
    }

    const over = overs.get(overNumber);

    over.runs += ball.totalRuns;
    over.wickets += ball.wickets;
    over.extras += ball.extraRuns;
    over.deliveries += 1;

    if (ball.isLegal) {
      over.legalBalls += 1;

      if (ball.totalRuns === 0) {
        over.dotBalls += 1;
      }
    }

    if (ball.batterRuns === 4) {
      over.fours += 1;
    }

    if (ball.batterRuns === 6) {
      over.sixes += 1;
    }
  }

  return Array.from(overs.values())
    .sort((a, b) => a.overNumber - b.overNumber)
    .map((over) => ({
      ...over,
      isComplete: over.legalBalls === 6,
    }));
}

// Calculate the fall of wickets in an innings
function calculateFallOfWickets(balls) {
  const fallOfWickets = [];

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  const orderedBalls = [...balls].sort(
    (a, b) => a.seq - b.seq
  );

  for (const ball of orderedBalls) {
    runs += ball.totalRuns;
    wickets += ball.wickets;

    if (ball.isLegal) {
      legalBalls += 1;
    }

    if (ball.wickets > 0) {
      fallOfWickets.push({
        wicketNumber: wickets,
        score: `${runs}/${wickets}`,
        runs,
        overs: formatOvers(legalBalls),
        dismissedPlayer: ball.dismissedPlayer,
        bowlerName: ball.bowlerName,
        dismissalType: ball.dismissalType,
        seq: ball.seq,
      });
    }
  }

  return fallOfWickets;
}

// Build a complete statistical context for an innings
function buildInningsContext(innings, balls) {
  const orderedBalls = [...balls].sort(
    (a, b) => a.seq - b.seq
  );

  const stats = calculateInningsStats(orderedBalls);

  const batting = calculateBattingStats(orderedBalls);

  const bowling = calculateBowlingStats(orderedBalls);

  const overs = calculateOverStats(orderedBalls);

  const fallOfWickets = calculateFallOfWickets(
    orderedBalls
  );

  // Build a complete delivery timeline for match analysis
const legalBallsByOver = new Map();

const deliveryTimeline = orderedBalls.map((ball) => {
  const legalBallsBefore =
    legalBallsByOver.get(ball.overNumber) || 0;

  const ballNumber = legalBallsBefore + 1;

  if (ball.isLegal) {
    legalBallsByOver.set(
      ball.overNumber,
      legalBallsBefore + 1
    );
  }

  return {
    seq: ball.seq,
    over: ball.overNumber + 1,
    ballNumber,
    batterName: ball.batterName,
    bowlerName: ball.bowlerName,
    batterRuns: ball.batterRuns,
    extraRuns: ball.extraRuns,
    totalRuns: ball.totalRuns,
    extraType: ball.extraType,
    wickets: ball.wickets,
    dismissedPlayer: ball.dismissedPlayer,
    dismissalType: ball.dismissalType,
    isLegal: ball.isLegal,
  };
});

  return {
    inningsId: innings.id,
    inningsNumber: innings.inningsNumber,
    cycleNumber: innings.cycleNumber,
    battingTeam: innings.battingTeam,
    bowlingTeam: innings.bowlingTeam,
    status: innings.status,

    stats,
    batting,
    bowling,
    overs,
    fallOfWickets,
    deliveryTimeline,

    recentDeliveries: orderedBalls.slice(-12).map((ball) => ({
      seq: ball.seq,
      over: ball.overNumber + 1,
      batterName: ball.batterName,
      bowlerName: ball.bowlerName,
      batterRuns: ball.batterRuns,
      extraRuns: ball.extraRuns,
      totalRuns: ball.totalRuns,
      extraType: ball.extraType,
      wickets: ball.wickets,
      dismissedPlayer: ball.dismissedPlayer,
      dismissalType: ball.dismissalType,
      isLegal: ball.isLegal,
    })),
  };
}

// Retrieve actual innings data and build its context
async function getInningsContext(inningsId) {
  const innings = await prisma.innings.findUnique({
    where: {
      id: inningsId,
    },
    select: {
      id: true,
      inningsNumber: true,
      cycleNumber: true,
      battingTeam: true,
      bowlingTeam: true,
      status: true,

      balls: {
        orderBy: {
          seq: "asc",
        },
        select: {
          seq: true,
          overNumber: true,
          batterName: true,
          nonStrikerName: true,
          bowlerName: true,
          batterRuns: true,
          extraRuns: true,
          totalRuns: true,
          extraType: true,
          wickets: true,
          dismissedPlayer: true,
          dismissalType: true,
          isLegal: true,
        },
      },
    },
  });

  if (!innings) {
    const error = new Error("Innings not found");
    error.statusCode = 404;
    throw error;
  }

  const { balls, ...inningsInfo } = innings;

  return buildInningsContext(inningsInfo, balls);
}

// Build the context of the current match cycle
async function getCurrentMatchContext(matchIdentifier) {
  // Read match and innings from the same database snapshot
const { match, inningsRecords } = await prisma.$transaction(
  async (tx) => {
    const match = await findMatchByIdOrSlug(
      matchIdentifier,
      tx
    );

    if (!match) {
      const error = new Error("Match not found");
      error.statusCode = 404;
      throw error;
    }

    const inningsRecords = await tx.innings.findMany({
      where: {
        matchId: match.id,
        cycleNumber: match.cycleNumber,
      },
      orderBy: {
        inningsNumber: "asc",
      },
      include: {
        balls: {
          orderBy: {
            seq: "asc",
          },
        },
      },
    });

    return {
      match,
      inningsRecords,
    };
  },
  {
    isolationLevel: "RepeatableRead",
  }
);

  const innings = inningsRecords.map((record) => {
    const { balls, ...inningsInfo } = record;

    return buildInningsContext(inningsInfo, balls);
  });

  const firstInnings = innings.find(
    (item) => item.inningsNumber === 1
  );

  const secondInnings = innings.find(
    (item) => item.inningsNumber === 2
  );

  const activeInnings = innings.find(
    (item) => item.status === "IN_PROGRESS"
  );

  let chase = null;

  if (
    firstInnings?.status === "COMPLETED" &&
    secondInnings
  ) {
    const target = firstInnings.stats.runs + 1;

    const runsRequired = Math.max(
      0,
      target - secondInnings.stats.runs
    );

    const maximumBalls =
      MATCH_CONFIG.oversPerInnings *
      MATCH_CONFIG.ballsPerOver;

    const ballsRemaining = Math.max(
      0,
      maximumBalls - secondInnings.stats.legalBalls
    );

    chase = {
      battingTeam: secondInnings.battingTeam,
      target,
      runsRequired,
      ballsRemaining,
      wicketsRemaining: Math.max(
        0,
        MATCH_CONFIG.maxWickets -
          secondInnings.stats.wickets
      ),
      requiredRunRate:
        runsRequired === 0
          ? 0
          : ballsRemaining > 0
            ? Number(
                (
                  (runsRequired *
                    MATCH_CONFIG.ballsPerOver) /
                  ballsRemaining
                ).toFixed(2)
              )
            : null,
    };
  }

  return {
    matchId: match.id,
    slug: match.slug,
    teamA: match.teamA,
    teamB: match.teamB,
    cycleNumber: match.cycleNumber,
    status: match.status,
    format: `T${MATCH_CONFIG.oversPerInnings}`,
    oversPerInnings: MATCH_CONFIG.oversPerInnings,
    currentInnings:
      activeInnings?.inningsNumber ?? match.currentInnings,
    innings,
    chase,
  };
}
module.exports = {
  formatOvers,
  calculateInningsStats,
  calculateBattingStats,
  calculateBowlingStats,
  calculateOverStats,
  calculateFallOfWickets,
  buildInningsContext,
  getInningsContext,
  getCurrentMatchContext,

};