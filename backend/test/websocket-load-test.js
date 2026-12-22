
const WebSocket = require("ws");
const http = require("http");

const TOTAL_CLIENTS = 50;
const BALLS_TO_TEST = 10;
const MAX_LATENCY = 1000;

const MATCH_ID = "demo";

function getLatestSequence() {
  return new Promise((resolve, reject) => {
    http.get(
      "http://localhost:5000/api/matches/demo/balls?since=0",
      (res) => {
        let data = "";

        res.on("data", (chunk) => {
          data += chunk;
        });

        res.on("end", () => {
          try {
            const result = JSON.parse(data);
            const balls = result.balls;

            resolve(
              balls.length > 0
                ? balls[balls.length - 1].seq
                : 0
            );
          } catch (error) {
            reject(error);
          }
        });
      }
    ).on("error", reject);
  });
}

async function runLoadTest() {
  const since = await getLatestSequence();

  console.log("Starting sequence:", since);
  console.log("Connecting", TOTAL_CLIENTS, "fans...");

  const clients = [];
  const results = [];

  for (let i = 0; i < TOTAL_CLIENTS; i++) {
    results.push({
      id: i + 1,
      received: 0,
      lastSeq: since,
      latencies: [],
      errors: [],
      connected: false,
      clockSkewCount: 0,
    });
  }

  let completed = false;
  let timeoutId = null;

  function finishTest() {
    if (completed) return;
    completed = true;

    if (timeoutId) {
      clearTimeout(timeoutId);
    }

    const successfulClients = results.filter(
      (client) =>
        client.connected &&
        client.received === BALLS_TO_TEST &&
        client.errors.length === 0
    ).length;

    const allLatencies = results.flatMap(
      (client) => client.latencies
    );

    const maxLatency = allLatencies.length
      ? Math.max(...allLatencies)
      : 0;

    const averageLatency = allLatencies.length
      ? allLatencies.reduce((sum, value) => sum + value, 0) /
        allLatencies.length
      : 0;

    const failedSequences = results.filter(
      (client) => client.received !== BALLS_TO_TEST
    ).length;

    console.log("\n========== LOAD TEST RESULTS ==========");
    console.log("Total clients:", TOTAL_CLIENTS);
    console.log("Successful clients:", successfulClients);
    console.log("Clients with incomplete results:", failedSequences);
    console.log("Total ball deliveries:", allLatencies.length);
    console.log("Average latency:", averageLatency.toFixed(2), "ms");
    console.log("Maximum latency:", maxLatency, "ms");

    const clockSkewCount = results.reduce(
      (sum, client) => sum + client.clockSkewCount,
      0
    );

    console.log("Negative timestamp samples:", clockSkewCount);

    console.log(
      "1-second latency target:",
      maxLatency <= MAX_LATENCY ? "PASSED" : "FAILED"
    );

    console.log(
      "50-client delivery target:",
      successfulClients === TOTAL_CLIENTS ? "PASSED" : "FAILED"
    );

    for (const ws of clients) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
    }
  }

  for (let i = 0; i < TOTAL_CLIENTS; i++) {
    const result = results[i];

    const ws = new WebSocket(
      `ws://localhost:5000/ws?matchId=${MATCH_ID}&since=${since}`
    );

    clients.push(ws);

    ws.on("open", () => {
      result.connected = true;
    });

    ws.on("message", (data) => {
      const receivedAt = Date.now();
      const message = JSON.parse(data);

      if (message.type !== "ball") return;

      if (message.seq !== result.lastSeq + 1) {
        result.errors.push("Sequence gap or incorrect order");
      }

      result.lastSeq = message.seq;
      result.received++;

      // Calculate server-to-client delivery latency
      const latency = receivedAt - message.sentAt;

      if (latency < 0) {
        result.clockSkewCount++;
      } else {
        result.latencies.push(latency);
      }

      if (
        results.every(
          (client) => client.received >= BALLS_TO_TEST
        )
      ) {
        finishTest();
      }
    });

    ws.on("error", (error) => {
      result.errors.push(error.message);
    });

    ws.on("close", () => {
      if (!completed && result.received < BALLS_TO_TEST) {
        result.errors.push("Connection closed early");
      }
    });
  }

  timeoutId = setTimeout(() => {
    if (!completed) {
      console.log("Load test timed out.");
      finishTest();
    }
  }, 60000);
}

runLoadTest().catch((error) => {
  console.error("Load test failed:", error.message);
});
