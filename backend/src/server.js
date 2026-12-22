
require("dotenv").config();

const express = require("express");
const http = require("http");

const prisma = require("./config/database");
const { notFound, errorHandler } = require("./middleware/error.middleware");
const healthRoutes = require("./routes/health.routes");
const matchesRoutes = require("./routes/matches.routes");
const { setupWebSocket } = require("./services/websocket.service");
const { startSimulator, stopSimulator } = require("./services/simulator.service");
const authRoutes = require("./routes/auth.routes");

const app = express();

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

async function startServer() {
  try {
    // Check database connection
    await prisma.$connect();
    console.log("Neon PostgreSQL connected successfully");

    server.listen(PORT, async () => {
      console.log(`Krikbuzz Live backend running on port ${PORT}`);

      const demoMatch = await prisma.match.findUnique({
        where: { slug: "demo" },
        select: { id: true },
      });

      if (demoMatch) {
        startSimulator(demoMatch.id);
      } else {
        console.log("Demo match not found. Simulator not started.");
      }
    });
  } catch (error) {
    console.error("Failed to start backend:", error.message);
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown() {
  console.log("Shutting down backend...");

  try {
    const demoMatch = await prisma.match.findUnique({
      where: { slug: "demo" },
      select: { id: true },
    });

    if (demoMatch) {
      stopSimulator(demoMatch.id);
    }

    await closeWebSocket();

    await new Promise((resolve) => {
      server.close(resolve);
    });

    await prisma.$disconnect();
    process.exit(0);
  } catch (error) {
    console.error("Error during shutdown:", error.message);
    process.exit(1);
  }
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

startServer();
