
require("dotenv").config();

const prisma = require("../src/config/database");

async function main() {
  // Create demo match if it does not exist
  const match = await prisma.match.upsert({
    where: {
      slug: "demo",
    },
    update: {},
    create: {
      slug: "demo",
      teamA: "India",
      teamB: "Australia",
      status: "LIVE",
      currentInnings: 1,
      cycleNumber: 1,
    },
  });

  // Check whether first innings already exists
  const existingInnings = await prisma.innings.findFirst({
    where: {
      matchId: match.id,
      cycleNumber: match.cycleNumber,
      inningsNumber: match.currentInnings,
    },
  });

  // Create first innings if missing
  if (!existingInnings) {
    await prisma.innings.create({
      data: {
        matchId: match.id,
        cycleNumber: match.cycleNumber,
        inningsNumber: match.currentInnings,
        battingTeam:
          match.currentInnings === 1 ? match.teamA : match.teamB,
        bowlingTeam:
          match.currentInnings === 1 ? match.teamB : match.teamA,
        status: "IN_PROGRESS",
      },
    });
  }

  console.log("Demo match and first innings are ready.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
