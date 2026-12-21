
require("dotenv").config();

const express = require("express");
const prisma = require("./config/database");
const { notFound, errorHandler } = require("./middleware/error.middleware");
const healthRoutes = require("./routes/health.routes");
const matchesRoutes = require("./routes/matches.routes");

const app = express();

app.use(express.json());
app.use("/api/matches", matchesRoutes);
app.use("/api/health", healthRoutes);

// Handle unknown routes
app.use(notFound);

// Handle application errors
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // Check database connection
    await prisma.$connect();
    console.log("Neon PostgreSQL connected successfully");

    app.listen(PORT, () => {
      console.log(`Krikbuzz Live backend running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to start backend:", error.message);
    process.exit(1);
  }
}

// Graceful shutdown
async function shutdown() {
  console.log("Shutting down backend...");

  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

startServer();
