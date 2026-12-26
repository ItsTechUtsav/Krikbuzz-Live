const prisma = require("../config/database");
const { getInningsContext } = require("./matchStats.service");
const { generateInningsSummary } = require("./gemini.service");

async function createInningsSummary(inningsId, { retryFailed = false } = {}) {
  const context = await getInningsContext(inningsId);

  if (context.status !== "COMPLETED") {
    throw new Error("Innings is not completed");
  }

  let summary;

  try {
    summary = await prisma.inningsSummary.create({
      data: {
        inningsId,
        status: "PENDING",
      },
    });
  } catch (error) {
    if (error.code !== "P2002") {
      throw error;
    }

    const existing = await prisma.inningsSummary.findUnique({
      where: { inningsId },
    });

    if (!existing) {
      throw error;
    }

    if (existing.status !== "FAILED" || !retryFailed) {
      return existing;
    }

    // Atomically claim a failed summary for retry
    const claimed = await prisma.inningsSummary.updateMany({
      where: {
        id: existing.id,
        status: "FAILED",
      },
      data: {
        status: "PENDING",
        failureReason: null,
        highlights: [],
      },
    });

    if (claimed.count !== 1) {
      return prisma.inningsSummary.findUnique({
        where: { inningsId },
      });
    }

    summary = existing;
  }

  try {
    const highlights = await generateInningsSummary(context);

    const completedSummary = await prisma.inningsSummary.update({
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
