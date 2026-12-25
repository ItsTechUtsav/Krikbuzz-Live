const { MATCH_CONFIG, TEAMS } = require("../config/cricket.config");

// Get the opening batters
function getOpeningBatters(battingTeam) {
  const team = TEAMS[battingTeam];

  if (!team) {
    throw new Error("Invalid batting team");
  }

  return {
    batterName: team.battingOrder[0],
    nonStrikerName: team.battingOrder[1],
  };
}

// Select the bowler according to the current over
function getBowler(bowlingTeam, overNumber) {
  const team = TEAMS[bowlingTeam];

  if (!team) {
    throw new Error("Invalid bowling team");
  }

  if (
    !Number.isInteger(overNumber) ||
    overNumber < 0 ||
    overNumber >= MATCH_CONFIG.oversPerInnings
  ) {
    throw new Error("Invalid over number");
  }

  return team.bowlingOrder[
    overNumber % team.bowlingOrder.length
  ];
}

// Calculate the batting state after a delivery
function rotateBatters(state, ball, battingTeam, legalBalls) {
  const team = TEAMS[battingTeam];

  if (!team) {
    throw new Error("Invalid batting team");
  }

  let { batterName, nonStrikerName, nextBatterIndex } = state;

  // Replace the dismissed batter
  if (ball.wickets > 0) {
    batterName = team.battingOrder[nextBatterIndex] || null;
    nextBatterIndex += 1;
  }

  // Rotate strike after odd batter runs
  if (ball.batterRuns % 2 !== 0) {
    [batterName, nonStrikerName] = [
      nonStrikerName,
      batterName,
    ];
  }

  // Rotate strike at the end of a completed over
  if (
    ball.isLegal &&
    legalBalls > 0 &&
    legalBalls % MATCH_CONFIG.ballsPerOver === 0
  ) {
    [batterName, nonStrikerName] = [
      nonStrikerName,
      batterName,
    ];
  }

  return {
    batterName,
    nonStrikerName,
    nextBatterIndex,
  };
}

// Reconstruct batting state from persisted deliveries
async function getCurrentPlayerState(client, innings) {
  const balls = await client.ball.findMany({
    where: {
      inningsId: innings.id,
    },
    orderBy: {
      seq: "asc",
    },
    select: {
      batterRuns: true,
      wickets: true,
      isLegal: true,
    },
  });

  let state = {
    ...getOpeningBatters(innings.battingTeam),
    nextBatterIndex: 2,
  };

  let legalBalls = 0;

  for (const ball of balls) {
    if (ball.isLegal) {
      legalBalls += 1;
    }

    state = rotateBatters(
      state,
      ball,
      innings.battingTeam,
      legalBalls
    );
  }

  return {
    ...state,
    legalBalls,
    overNumber: Math.floor(
      legalBalls / MATCH_CONFIG.ballsPerOver
    ),
  };
}

module.exports = {
  getOpeningBatters,
  getBowler,
  rotateBatters,
  getCurrentPlayerState,

};