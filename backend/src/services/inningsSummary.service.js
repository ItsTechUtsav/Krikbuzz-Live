const prisma = require("../config/database");
const { getInningsContext } = require("./matchStats.service");
const { generateInningsSummary } = require("./gemini.service");

// Generate and persist a completed innings summary
async function createInningsSummary(inningsId) {
  const context = await getInningsContext(inningsId);

  if (context.status !== "COMPLETED") {
    throw new Error("Innings is not completed");
  }

  let summary;

  // Create only one summary record per innings
  try {
    summary = await prisma.inningsSummary.create({
      data: {
        inningsId,
        status: "PENDING",
      },
    });
  } catch (error) {
    if (error.code === "P2002") {
      // A summary already exists for this innings
      return prisma.inningsSummary.findUnique({
        where: {
          inningsId,
        },
      });
    }

    throw error;
  }

  try {
    const highlights = await generateInningsSummary(context);

    const completedSummary =
      await prisma.inningsSummary.update({
        where: {
          id: summary.id,
        },
        data: {
          highlights,
          status: "COMPLETED",
          failureReason: null,
        },
      });

    console.log("AI innings summary generated:", {
      inningsId,
      cycleNumber: context.cycleNumber,
      inningsNumber: context.inningsNumber,
    });

    return completedSummary;
  } catch (error) {
    const failureReason =
      error.status === 429 || error.code === 429
        ? "AI rate limit or quota exceeded"
        : "AI summary generation failed";

    console.error("Innings summary error:", {
      inningsId,
      reason: failureReason,
    });

    return prisma.inningsSummary.update({
      where: {
        id: summary.id,
      },
      data: {
        status: "FAILED",
        failureReason,
      },
    });
  }
}

// Retrieve the saved summary of an innings
async function getInningsSummary(inningsId) {
  return prisma.inningsSummary.findUnique({
    where: {
      inningsId,
    },
    select: {
      inningsId: true,
      highlights: true,
      status: true,
      createdAt: true,
      updatedAt: true,
    },
  });
}

module.exports = {
  createInningsSummary,
  getInningsSummary,
};