
// Calculate batting statistics from stored deliveries
export function calculateBattingStats(balls = []) {
  const batters = new Map();

  function addBatter(name) {
    if (!name || batters.has(name)) return;

    batters.set(name, {
      id: name,
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      strikeRate: "0.00",
    });
  }

  for (const ball of balls) {
    addBatter(ball.batterName);
    addBatter(ball.nonStrikerName);

    const batter = batters.get(ball.batterName);

    if (!batter) continue;

    // Count only runs scored by the batter
    batter.runs += ball.batterRuns;

    // Wides do not count as balls faced
    if (ball.extraType !== "WIDE") {
      batter.balls += 1;
    }

    // Count boundaries
    if (ball.batterRuns === 4) {
      batter.fours += 1;
    }

    if (ball.batterRuns === 6) {
      batter.sixes += 1;
    }
  }

  // Calculate strike rate for each batter
  return Array.from(batters.values()).map((batter) => ({
    ...batter,
    strikeRate:
      batter.balls > 0
        ? ((batter.runs * 100) / batter.balls).toFixed(2)
        : "0.00",
  }));
}

// Calculate bowling statistics from stored deliveries
export function calculateBowlingStats(balls = []) {
  const bowlers = new Map();

  for (const ball of balls) {
    const name = ball.bowlerName;

    if (!name) continue;

    if (!bowlers.has(name)) {
      bowlers.set(name, {
        id: name,
        name,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
      });
    }

    const bowler = bowlers.get(name);

    // Count only legal deliveries
    if (ball.isLegal) {
      bowler.legalBalls += 1;
    }

    // Count runs conceded by the bowler
    bowler.runs += ball.batterRuns;

    // Wides and no-balls are charged to the bowler
    if (
      ball.extraType === "WIDE" ||
      ball.extraType === "NO_BALL"
    ) {
      bowler.runs += ball.extraRuns;
    }

    // Count wickets credited to the bowler
    if (
      ball.wickets > 0 &&
      [
        "BOWLED",
        "CAUGHT",
        "LBW",
        "STUMPED",
        "HIT_WICKET",
      ].includes(ball.dismissalType)
    ) {
      bowler.wickets += ball.wickets;
    }
  }

  

  return Array.from(bowlers.values()).map((bowler) => ({
    ...bowler,

    overs: `${Math.floor(bowler.legalBalls / 6)}.${bowler.legalBalls % 6}`,

    economy:
      bowler.legalBalls > 0
        ? ((bowler.runs * 6) / bowler.legalBalls).toFixed(2)
        : "0.00",
  }));
}

// Calculate extra runs in the current innings
export function calculateExtras(balls = []) {
  const extras = {
    total: 0,
    wides: 0,
    noBalls: 0,
    byes: 0,
    legByes: 0,
    other: 0,
  };

  for (const ball of balls) {
    const runs = ball.extraRuns || 0;

    extras.total += runs;

    switch (ball.extraType) {
      case "WIDE":
        extras.wides += runs;
        break;

      case "NO_BALL":
        extras.noBalls += runs;
        break;

      case "BYE":
        extras.byes += runs;
        break;

      case "LEG_BYE":
        extras.legByes += runs;
        break;

      default:
        extras.other += runs;
    }
  }

  return extras;
}
