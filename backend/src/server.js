require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");

const prisma = require("./config/database");
const { notFound, errorHandler } = require("./middleware/error.middleware");
const healthRoutes = require("./routes/health.routes");
const matchesRoutes = require("./routes/matches.routes");
const { setupWebSocket } = require("./services/websocket.service");
const {
  startSimulator,
  stopSimulator,
} = require("./services/simulator.service");
const authRoutes = require("./routes/auth.routes");

const app = express();

// Allow requests from the frontend
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:5173",
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use(express.json());
app.use("/api/auth", authRoutes);
app.use("/api/matches", matchesRoutes);
app.use("/api/health", healthRoutes);

// Handle unknown routes
app.use(notFound);

// Handle application errors
app.use(errorHandler);

const server = http.createServer(app);
const closeWebSocket = setupWebSocket(server);

const PORT = process.env.PORT || 5000;

let demoMatchId = null;

async function startServer() {
  try {
    // Check database connection
    await prisma.$connect();
    console.log("Neon PostgreSQL connected successfully");

    // Find demo match before starting the HTTP server
    const demoMatch = await prisma.match.findUnique({
      where: { slug: "demo" },
      select: { id: true },
    });

    // Start HTTP server and catch startup errors
    await new Promise((resolve, reject) => {
      const onError = (error) => {
        reject(error);
      };

      server.once("error", onError);

      server.listen(PORT, () => {
        server.removeListener("error", onError);
        resolve();
      });
    });

    console.log(`Krikbuzz Live backend running on port ${PORT}`);

    if (demoMatch) {
      demoMatchId = demoMatch.id;
      startSimulator(demoMatchId);
    } else {
      console.log("Demo match not found. Simulator not started.");
    }
  } catch (error) {
    console.error("Failed to start backend:", error.message);

    await prisma.$disconnect().catch((disconnectError) => {
      console.error("Database disconnect error:", disconnectError.message);
    });

    process.exit(1);
  }
}

// Graceful shutdown
let isShuttingDown = false;

async function shutdown() {
  if (isShuttingDown) {
    console.log("Shutdown is already in progress.");
    return;
  }

  isShuttingDown = true;
  console.log("Shutting down backend...");

  const shutdownTimer = setTimeout(() => {
    console.error("Graceful shutdown timed out. Forcing exit.");
    process.exit(1);
  }, 15000);

  shutdownTimer.unref();

  try {
    if (demoMatchId) {
      stopSimulator(demoMatchId);
    }

    await closeWebSocket();

    if (server.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    await prisma.$disconnect();

    clearTimeout(shutdownTimer);
    console.log("Backend shutdown completed successfully.");
    process.exit(0);
  } catch (error) {
    console.error("Shutdown error:", error.message);
    await prisma.$disconnect().catch(() => {});
    clearTimeout(shutdownTimer);
    process.exit(1);
  }
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

process.on("uncaughtExceptionMonitor", (error, origin) => {
  console.error("Fatal backend error:", {
    origin,
    message: error.message,
    stack: error.stack,
    timestamp: new Date().toISOString(),
  });
});

startServer();
