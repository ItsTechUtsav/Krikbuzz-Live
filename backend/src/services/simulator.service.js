
const { createBall } = require("./ball.service");
const { broadcastBall } = require("./websocket.service");
const { createBallCommentary } = require("./commentary.service");

// Generate one random cricket delivery
function generateDelivery() {
  const outcomes = [
    { batterRuns: 0, extraRuns: 0, totalRuns: 0, wickets: 0, isLegal: true },
    { batterRuns: 1, extraRuns: 0, totalRuns: 1, wickets: 0, isLegal: true },
    { batterRuns: 2, extraRuns: 0, totalRuns: 2, wickets: 0, isLegal: true },
    { batterRuns: 3, extraRuns: 0, totalRuns: 3, wickets: 0, isLegal: true },
    { batterRuns: 4, extraRuns: 0, totalRuns: 4, wickets: 0, isLegal: true },
    { batterRuns: 6, extraRuns: 0, totalRuns: 6, wickets: 0, isLegal: true },
    {

        batterRuns: 0,
        extraRuns: 1,
        totalRuns: 1,
        extraType: "WIDE",
        wickets: 0,
        isLegal: false,
    },
    { batterRuns: 0, extraRuns: 0, totalRuns: 0, wickets: 1, isLegal: true },
  ];

  return outcomes[Math.floor(Math.random() * outcomes.length)];
}

module.exports = {
  generateDelivery,
  simulateBall,
  startSimulator,
  stopSimulator,
};

async function simulateBall(matchId) {
  const delivery = generateDelivery();

  const ball = await createBall(matchId, {
    batterName: "Rohit Sharma",
    nonStrikerName: "Virat Kohli",
    bowlerName: "Pat Cummins",
    ...delivery,
  });

  // Broadcast only after the ball is saved
  broadcastBall(matchId, ball);

  createBallCommentary(ball).catch((error) => {
  console.error("Background commentary error:", error.message);
});

  return ball;
}


const activeSimulators = new Map();

// Start automatic ball simulation
function startSimulator(matchId) {
  if (activeSimulators.has(matchId)) {
    console.log("Simulator is already running for this match.");
    return;
  }

  console.log("Simulator started for match:", matchId);

  let stopped = false;
  let timer = null;

  async function runSimulation() {
    if (stopped) return;

    try {
      const ball = await simulateBall(matchId);

      console.log(
        `Ball #${ball.seq}: ${ball.totalRuns} runs, ${ball.wickets} wickets`
      );
    } catch (error) {
      console.error("Simulator error:", error.message);
      stopSimulator(matchId);
      return;
    }

    if (!stopped) {
      timer = setTimeout(runSimulation, 3000);
    }
  }

  activeSimulators.set(matchId, {
    stop: () => {
      stopped = true;
      clearTimeout(timer);
    },
  });

  runSimulation();
}

// Stop automatic ball simulation
function stopSimulator(matchId) {
  const simulator = activeSimulators.get(matchId);

  if (simulator) {
    simulator.stop();
    activeSimulators.delete(matchId);
    console.log("Simulator stopped for match:", matchId);
  }
}

