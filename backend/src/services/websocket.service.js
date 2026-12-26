const { WebSocketServer, WebSocket } = require("ws");
const { URL } = require("url");
const prisma = require("../config/database");
const { findMatchByIdOrSlug } = require("./match.service");

const matchClients = new Map();

const MAX_QUEUED_BALLS = 1000;
const MAX_QUEUED_CHAT_MESSAGES = 500;
const MAX_QUEUED_COMMENTARIES = 500;

function sendBall(ws, ball) {
  if (ws.readyState !== WebSocket.OPEN) {
    return;
  }

  const MAX_BUFFER_SIZE = 1024 * 1024;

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
    }),
  );
}

function broadcastBall(matchId, ball) {
  const clients = matchClients.get(matchId);

  if (!clients) {
    return;
  }

  for (const client of clients) {
    if (!client.ready) {
      if (client.queue.length >= MAX_QUEUED_BALLS) {
        console.log(
          "WebSocket replay queue limit reached. Closing slow client.",
        );
        client.ws.close(1013, "Replay queue exceeded. Please reconnect.");
        continue;
      }

      client.queue.push(ball);
    } else {
      sendBall(client.ws, ball);
    }
  }
}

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
    }),
  );
}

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
    }),
  );
}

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

function setupWebSocket(server) {
  const wss = new WebSocketServer({ noServer: true });
  let isClosing = false;

  server.on("upgrade", async (request, socket, head) => {
    if (isClosing) {
      socket.destroy();
      return;
    }

    try {
      const requestUrl = new URL(request.url, `http://${request.headers.host}`);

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
            "\r\n",
        );

        socket.destroy();
        return;
      }

      const match = await findMatchByIdOrSlug(matchSlug);

      if (!match || isClosing || socket.destroyed) {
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
      const latestBall = await prisma.ball.findFirst({
        where: { matchId },
        orderBy: { seq: "desc" },
        select: { seq: true },
      });

      const highWaterMark = latestBall ? latestBall.seq : 0;

      if (since > highWaterMark) {
        ws.close(1008, "Invalid sequence number");
        return;
      }

      // Replay missed balls in batches of 100
      let lastSentSeq = since;

      while (lastSentSeq < highWaterMark) {
        if (isClosing || ws.readyState !== WebSocket.OPEN) {
          return;
        }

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

        if (isClosing || ws.readyState !== WebSocket.OPEN) {
          return;
        }

        if (missedBalls.length === 0) {
          break;
        }

        for (const ball of missedBalls) {
          const { commentary, innings, ...ballData } = ball;

          const formattedBall = {
            ...ballData,
            inningsNumber: innings.inningsNumber,
            cycleNumber: innings.cycleNumber,
            battingTeam: innings.battingTeam,
            bowlingTeam: innings.bowlingTeam,
            commentary:
              commentary?.status === "COMPLETED" ? commentary.commentary : null,
          };

          sendBall(ws, formattedBall);
          lastSentSeq = ball.seq;
        }
      }

      if (isClosing || ws.readyState !== WebSocket.OPEN) {
        return;
      }
      client.queue.sort((a, b) => a.seq - b.seq);

      for (const ball of client.queue) {
        if (ball.seq > highWaterMark) {
          sendBall(ws, ball);
        }
      }

      for (const message of client.chatQueue) {
        sendChatMessage(ws, message);
      }

      client.chatQueue = [];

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

  // WebSocket heartbeat
  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        client.terminate();
        continue;
      }

      client.isAlive = false;
      client.ping();
    }
  }, 30000);

  // Graceful shutdown
  function closeWebSocket() {
    isClosing = true;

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
