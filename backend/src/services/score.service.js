function calculateScore(balls) {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;

  for (const ball of balls) {
    runs += ball.totalRuns;
    wickets += ball.wickets;

    if (ball.isLegal) {
      legalBalls++;
    }
  }

  const overs = `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

  const runRate =
    legalBalls === 0
      ? 0
      : Number((runs / (legalBalls / 6)).toFixed(2));

  return {
    runs,
    wickets,
    overs,
    legalBalls,
    runRate,
  };
}

module.exports = {
  calculateScore,
};