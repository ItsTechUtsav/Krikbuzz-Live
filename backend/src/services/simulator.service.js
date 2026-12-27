const { createBall } = require("./ball.service");
const { broadcastBall } = require("./websocket.service");
const { createBallCommentary } = require("./commentary.service");
const { MATCH_CONFIG } = require("../config/cricket.config");
const { createInningsSummary } = require("./inningsSummary.service");

// Generate one random cricket delivery
function generateDelivery() {
  const outcomes = [
    {
      weight: 28,
      batterRuns: 0,
      extraRuns: 0,
      totalRuns: 0,
      wickets: 0,
      isLegal: true,
    },
    {
      weight: 29,
      batterRuns: 1,
      extraRuns: 0,
      totalRuns: 1,
      wickets: 0,
      isLegal: true,
    },
    {
      weight: 10,
      batterRuns: 2,
      extraRuns: 0,
      totalRuns: 2,
      wickets: 0,
      isLegal: true,
    },
    {
      weight: 2,
      batterRuns: 3,
      extraRuns: 0,
      totalRuns: 3,
      wickets: 0,
      isLegal: true,
    },
    {
      weight: 15,
      batterRuns: 4,
      extraRuns: 0,
      totalRuns: 4,
      wickets: 0,
      isLegal: true,
    },
    {
      weight: 9,
      batterRuns: 6,
      extraRuns: 0,
      totalRuns: 6,
      wickets: 0,
      isLegal: true,
    },
    {
      weight: 3,
      batterRuns: 0,
      extraRuns: 1,
      totalRuns: 1,
      extraType: "WIDE",
      wickets: 0,
      isLegal: false,
    },
    {
      weight: 4,
      batterRuns: 0,
      extraRuns: 0,
      totalRuns: 0,
      wickets: 1,
      isLegal: true,
    },
  ];

  const totalWeight = outcomes.reduce(
    (sum, outcome) => sum + outcome.weight,
    0,
  );

  let random = Math.random() * totalWeight;

  for (const outcome of outcomes) {
    random -= outcome.weight;

    if (random < 0) {
      const { weight, ...delivery } = outcome;
      return delivery;
    }
  }

  throw new Error("Failed to generate delivery");
}

module.exports = {
  generateDelivery,
  simulateBall,
  startSimulator,
  stopSimulator,
};

async function simulateBall(matchId) {
  const delivery = generateDelivery();

  const { inningsCompleted, ...ball } = await createBall(matchId, delivery);

  // Broadcast the ball immediately
  broadcastBall(matchId, ball);

  // Generate ball commentary in the background
  createBallCommentary(ball).catch((error) => {
    console.error("Background commentary error:", error.message);
  });

  // Generate summary only when an innings finishes
  if (inningsCompleted) {
    createInningsSummary(ball.inningsId).catch((error) => {
      console.error("Background innings summary error:", error.message);
    });
  }

  return ball;
}

const activeSimulators = new Map();

// Identify temporary database and network failures
function isRetryableError(error) {
  if (
    error?.code === "P2028" &&
    error.message?.includes("Unable to start a transaction")
  ) {
    return true;
  }
  const retryableCodes = new Set([
    "P1001",
    "P1002",
    "P1008",
    "P1017",
    "P2024",
    "P2034",
    "ECONNRESET",
    "ECONNREFUSED",
    "ETIMEDOUT",
    "EPIPE",
    "EAI_AGAIN",
    "57P01",
    "57P02",
    "57P03",
    "40001",
    "40P01",
  ]);

  return (
    retryableCodes.has(error?.code) || retryableCodes.has(error?.cause?.code)
  );
}

// Start automatic ball simulation
function startSimulator(matchId) {
  if (activeSimulators.has(matchId)) {
    console.log("Simulator is already running for this match.");
    return;
  }

  console.log("Simulator started for match:", matchId);

  let stopped = false;
  let timer = null;
  let consecutiveFailures = 0;

  const MAX_RETRY_DELAY_MS = 30000;

  async function runSimulation() {
    if (stopped) return;

    const startedAt = performance.now();

    try {
      const ball = await simulateBall(matchId);
      consecutiveFailures = 0;

      console.log(
        `Ball #${ball.seq}: ${ball.totalRuns} runs, ${ball.wickets} wickets`,
      );
    } catch (error) {
      if (!isRetryableError(error)) {
        console.error("Non-retryable simulator error:", {
          matchId,
          code: error.code || "UNKNOWN",
          message: error.message,
          stack: error.stack,
        });

        stopSimulator(matchId);
        return;
      }
      consecutiveFailures += 1;

      const retryDelay = Math.min(
        MATCH_CONFIG.ballIntervalMs *
          Math.pow(2, Math.min(consecutiveFailures - 1, 10)),
        MAX_RETRY_DELAY_MS,
      );

      console.error("Simulator error:", {
        matchId,
        code: error.code || "UNKNOWN",
        message: error.message,
        consecutiveFailures,
        retryDelayMs: retryDelay,
      });

      if (!stopped) {
        timer = setTimeout(runSimulation, retryDelay);
      }

      return;
    }

    if (!stopped) {
      const elapsed = performance.now() - startedAt;

      const delay = Math.max(0, MATCH_CONFIG.ballIntervalMs - elapsed);

      if (elapsed > MATCH_CONFIG.ballIntervalMs) {
        console.warn(
          `Simulator exceeded target interval: ${Math.round(elapsed)}ms`,
        );
      }

      timer = setTimeout(runSimulation, delay);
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
