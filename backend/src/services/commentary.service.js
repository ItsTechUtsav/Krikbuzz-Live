const prisma = require("../config/database");
const { generateBallCommentary } = require("./gemini.service");
const { broadcastCommentary } = require("./websocket.service");

const STALE_PENDING_MS = 2 * 60 * 1000;

async function createBallCommentary(ball, { retryFailed = false } = {}) {
  let commentaryRecord;

  try {
    try {
      commentaryRecord = await prisma.ballCommentary.create({
        data: {
          ballId: ball.id,
          status: "PENDING",
        },
      });
    } catch (error) {
      if (error.code !== "P2002") {
        throw error;
      }

      const existing = await prisma.ballCommentary.findUnique({
        where: {
          ballId: ball.id,
        },
      });

      if (!existing || !retryFailed) {
        return existing;
      }

      const staleBefore = new Date(Date.now() - STALE_PENDING_MS);

      const claimed = await prisma.ballCommentary.updateMany({
        where: {
          id: existing.id,
          OR: [
            { status: "FAILED" },
            {
              status: "PENDING",
              updatedAt: {
                lt: staleBefore,
              },
            },
          ],
        },
        data: {
          status: "PENDING",
          commentary: null,
          failureReason: null,
        },
      });

      if (claimed.count !== 1) {
        return existing;
      }

      commentaryRecord = await prisma.ballCommentary.findUnique({
        where: {
          id: existing.id,
        },
      });
    }

    const commentary = await generateBallCommentary(ball);

    const updated = await prisma.ballCommentary.updateMany({
      where: {
        id: commentaryRecord.id,
        status: "PENDING",
        updatedAt: commentaryRecord.updatedAt,
      },
      data: {
        commentary,
        status: "COMPLETED",
        failureReason: null,
      },
    });

    if (updated.count !== 1) {
      return;
    }

    broadcastCommentary(ball.matchId, {
      ballId: ball.id,
      seq: ball.seq,
      commentary,
    });
  } catch (error) {
    console.error("AI commentary generation failed:", error.message);

    if (commentaryRecord) {
      await prisma.ballCommentary
        .updateMany({
          where: {
            id: commentaryRecord.id,
            status: "PENDING",
            updatedAt: commentaryRecord.updatedAt,
          },
          data: {
            status: "FAILED",
            failureReason: error.message.slice(0, 500),
          },
        })
        .catch((dbError) => {
          console.error("Failed to update commentary status:", dbError.message);
        });
    }
  }
}

module.exports = {
  createBallCommentary,
};
