
const { WebSocketServer, WebSocket } = require("ws");
const { URL } = require("url");
const prisma = require("../config/database");
const { findMatchByIdOrSlug } = require("./match.service");

// Store connected fans separately for each match
const matchClients = new Map();

const MAX_QUEUED_BALLS = 1000;
const MAX_QUEUED_CHAT_MESSAGES = 500;
const MAX_QUEUED_COMMENTARIES = 500;

// Send one ball to a connected client
function sendBall(ws, ball) {
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }

  // Check if the client has too much unsent data
  const MAX_BUFFER_SIZE = 1024 * 1024; // 1 MB

  if (ws.bufferedAmount > MAX_BUFFER_SIZE) {
    console.log("Slow client detected. Closing connection.");
    ws.close(1013, "Client is too slow. Please reconnect.");
    return;
  }

  ws.send(
    JSON.stringify({
      type: "ball",
      seq: ball.seq,
      sentAt: Date.now(),
      ball,
    })
  );
}

// Send a new ball to all fans of a match
function broadcastBall(matchId, ball) {
  const clients = matchClients.get(matchId);

  if (!clients) {
    return;
  }

  for (const client of clients) {
    if (!client.ready) {
      // Protect replay queue from unlimited growth
      if (client.queue.length >= MAX_QUEUED_BALLS) {
        console.log("WebSocket replay queue limit reached. Closing slow client.");
        client.ws.close(1013, "Replay queue exceeded. Please reconnect.");
        continue;
      }

      // Queue balls while old balls are being replayed
      client.queue.push(ball);
    } else {
      sendBall(client.ws, ball);
    }
  }
}

// Send one chat message to a connected client
function sendChatMessage(ws, message) {
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }

  const MAX_BUFFER_SIZE = 1024 * 1024;

  if (ws.bufferedAmount > MAX_BUFFER_SIZE) {
    console.log("Slow chat client detected. Closing connection.");
    ws.close(1013, "Client is too slow. Please reconnect.");
    return;
  }

  ws.send(
    JSON.stringify({
      type: "chat",
      message,
    })
  );
}

// Send AI commentary to a connected client
function sendCommentary(ws, commentary) {
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }

  const MAX_BUFFER_SIZE = 1024 * 1024;

  if (ws.bufferedAmount > MAX_BUFFER_SIZE) {
    console.log("Slow commentary client detected. Closing connection.");
    ws.close(1013, "Client is too slow. Please reconnect.");
    return;
  }

  ws.send(
    JSON.stringify({
      type: "commentary",
      ...commentary,
    })
  );
}

// Broadcast AI commentary to all fans of a match
function broadcastCommentary(matchId, commentary) {
  const clients = matchClients.get(matchId);

  if (!clients) {
    return;
  }

  for (const client of clients) {
    if (!client.ready) {
      if (client.commentaryQueue.length >= MAX_QUEUED_COMMENTARIES) {
        console.log("Commentary queue limit reached. Closing slow client.");
        client.ws.close(1013, "Commentary queue exceeded. Please reconnect.");
        continue;
      }

      client.commentaryQueue.push(commentary);
    } else {
      sendCommentary(client.ws, commentary);
    }
  }
}

// Broadcast a chat message to all fans of a match
function broadcastChatMessage(matchId, message) {
  const clients = matchClients.get(matchId);

  if (!clients) {
    return;
  }

  for (const client of clients) {
    if (!client.ready) {
      if (client.chatQueue.length >= MAX_QUEUED_CHAT_MESSAGES) {
        console.log("Chat replay queue limit reached. Closing slow client.");
        client.ws.close(1013, "Chat queue exceeded. Please reconnect.");
        continue;
      }

      client.chatQueue.push(message);
    } else {
      sendChatMessage(client.ws, message);
    }
  }
}

// Attach WebSocket to the existing HTTP server
function setupWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", async (request, socket, head) => {
    try {
      const requestUrl = new URL(
        request.url,
        `http://${request.headers.host}`
      );

      if (requestUrl.pathname !== "/ws") {
        socket.destroy();
        return;
      }

      const matchSlug = requestUrl.searchParams.get("matchId");
      const sinceValue = requestUrl.searchParams.get("since") || "0";
      const since = Number(sinceValue);

      if (
        !matchSlug ||
        !/^\d+$/.test(sinceValue) ||
        !Number.isSafeInteger(since) ||
        since < 0
      ) {
        socket.write(
          "HTTP/1.1 400 Bad Request\r\n" +
          "connection: close\r\n" +
          "content-length: 0\r\n" +
          "\r\n"
        );

        socket.destroy();
        return;
      }

      // Find the match using its public slug
      const match = await findMatchByIdOrSlug(matchSlug);

      if (!match) {
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, match.id, since);
      });
    } catch (error) {
      console.error("WebSocket connection error:", error.message);
      socket.destroy();
    }
  });

  wss.on("connection", async (ws, matchId, since) => {
    // Mark the connection as alive
    ws.isAlive = true;

    ws.on("pong", () => {
      ws.isAlive = true;
    });

    const client = {
      ws,
      ready: false,
      queue: [],
      chatQueue: [],
      commentaryQueue: [],
    };

    if (!matchClients.has(matchId)) {
      matchClients.set(matchId, new Set());
    }

    const clients = matchClients.get(matchId);
    clients.add(client);

    ws.on("close", () => {
      clients.delete(client);

      if (clients.size === 0) {
        matchClients.delete(matchId);
      }
    });

    ws.on("error", (error) => {
      console.error("WebSocket client error:", error.message);
    });

    try {
      // Capture the latest saved sequence number
      const latestBall = await prisma.ball.findFirst({
        where: { matchId },
        orderBy: { seq: "desc" },
        select: { seq: true },
      });

      const highWaterMark = latestBall ? latestBall.seq : 0;

      // Reject a sequence number that is ahead of the latest saved ball
      if (since > highWaterMark) {
        ws.close(1008, "Invalid sequence number");
        return;
      }

      // Fetch and send missed balls in batches of 100
      let lastSentSeq = since;

      while (lastSentSeq < highWaterMark) {
        const missedBalls = await prisma.ball.findMany({
          where: {
            matchId,
            seq: {
              gt: lastSentSeq,
              lte: highWaterMark,
            },
          },
          orderBy: { seq: "asc" },
          take: 100,
          include: {
  innings: {
    select: {
      inningsNumber: true,
      cycleNumber: true,
      battingTeam: true,
      bowlingTeam: true,
    },
  },
  commentary: {
    select: {
      commentary: true,
      status: true,
    },
  },
},
        });

        // Stop when no more missed balls are available
        if (missedBalls.length === 0) {
          break;
        }

        // Send this batch in sequence order
        for (const ball of missedBalls) {
          const { commentary, innings, ...ballData } = ball;

const formattedBall = {
  ...ballData,
  inningsNumber: innings.inningsNumber,
  cycleNumber: innings.cycleNumber,
  battingTeam: innings.battingTeam,
  bowlingTeam: innings.bowlingTeam,
  commentary:
    commentary?.status === "COMPLETED"
      ? commentary.commentary
      : null,
};

          sendBall(ws, formattedBall);
          lastSentSeq = ball.seq;
        }
      }

      // Send new balls that arrived during replay
      client.queue.sort((a, b) => a.seq - b.seq);

      for (const ball of client.queue) {
        if (ball.seq > highWaterMark) {
          sendBall(ws, ball);
        }
      }

      // Deliver chat messages received during ball replay
      for (const message of client.chatQueue) {
        sendChatMessage(ws, message);
      }

      client.chatQueue = [];

      // Deliver commentary generated during ball replay
      for (const commentary of client.commentaryQueue) {
        sendCommentary(ws, commentary);
      }

      client.commentaryQueue = [];

      client.queue = [];
      client.ready = true;
    } catch (error) {
      console.error("WebSocket replay error:", error.message);
      ws.close(1011, "Unable to replay missed balls");
    }
  });

  // Check connected clients every 30 seconds
  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        // Client did not respond to the previous ping
        client.terminate();
        continue;
      }

      // Wait for the client's Pong response
      client.isAlive = false;
      client.ping();
    }
  }, 30000);

  // Gracefully close WebSocket connections
  function closeWebSocket() {
    return new Promise((resolve) => {
      clearInterval(heartbeatInterval);

      const shutdownTimer = setTimeout(() => {
        console.log("Force closing remaining WebSocket clients.");

        for (const client of wss.clients) {
          client.terminate();
        }
      }, 5000);

      wss.close(() => {
        clearTimeout(shutdownTimer);
        console.log("WebSocket service closed.");
        resolve();
      });

      for (const client of wss.clients) {
        client.close(1001, "Server is shutting down");
      }
    });
  }

  console.log("WebSocket service initialized");

  return closeWebSocket;
}

module.exports = {
  setupWebSocket,
  broadcastBall,
  broadcastChatMessage,
  broadcastCommentary,
};
