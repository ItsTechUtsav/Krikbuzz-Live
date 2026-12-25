require("dotenv").config();

const prisma = require("../src/config/database");

const {
  getInningsStats,
  startNextCycle,
} = require("../src/services/matchLifecycle.service");

async function transitionToT10() {
  const result = await prisma.$transaction(async (tx) => {
    // Lock the demo match
    const lockedMatches = await tx.$queryRaw`
      SELECT "id"
      FROM "Match"
      WHERE "slug" = 'demo'
      FOR UPDATE
    `;

    if (lockedMatches.length !== 1) {
      throw new Error("Demo match not found");
    }

    const match = await tx.match.findUnique({
      where: { slug: "demo" },
    });

    // Prevent accidental repeated migration
    if (
      match.cycleNumber !== 1 ||
      match.currentInnings !== 1
    ) {
      throw new Error("Legacy transition already applied or invalid state");
    }

    const innings = await tx.innings.findFirst({
      where: {
        matchId: match.id,
        cycleNumber: 1,
        inningsNumber: 1,
        status: "IN_PROGRESS",
      },
    });

    if (!innings) {
      throw new Error("Legacy innings not found");
    }

    const stats = await getInningsStats(tx, innings.id);

    // Verify this is the expected legacy innings
    if (
      innings.id !== "aadaf1b7-2d3e-4a3a-844d-f069c23f16e4" ||
      stats.legalBalls !== 5832 ||
      stats.wickets !== 813 ||
      stats.runs !== 14013
    ) {
      throw new Error("Legacy innings state has changed");
    }

    // Close unfinished legacy prediction windows
    await tx.overState.updateMany({
      where: {
        inningsId: innings.id,
        status: {
          in: ["OPEN", "LOCKED"],
        },
      },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    // Archive the legacy innings
    await tx.innings.update({
      where: { id: innings.id },
      data: { status: "COMPLETED" },
    });

    // Initialize the first proper T10 cycle
    const nextCycle = await startNextCycle(tx, match);

    return {
      previousCycle: match.cycleNumber,
      newCycle: nextCycle.match.cycleNumber,
      matchId: match.id,
      newInningsId: nextCycle.innings.id,
      battingTeam: nextCycle.innings.battingTeam,
      bowlingTeam: nextCycle.innings.bowlingTeam,
    };
  });

  console.log("T10 transition successful:", result);
}

transitionToT10()
  .catch((error) => {
    console.error("Transition failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });