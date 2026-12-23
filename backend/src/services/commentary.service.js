
const prisma = require("../config/database");
const { generateBallCommentary } = require("./gemini.service");
const { broadcastCommentary } = require("./websocket.service");

// Generate and save AI commentary without blocking the live feed
async function createBallCommentary(ball) {
  let commentaryRecord;

  try {
    commentaryRecord = await prisma.ballCommentary.create({
      data: {
        ballId: ball.id,
        status: "PENDING",
      },
    });

    const commentary = await generateBallCommentary(ball);

    const updatedCommentary = await prisma.ballCommentary.update({
      where: {
        id: commentaryRecord.id,
      },
      data: {
        commentary,
        status: "COMPLETED",
        failureReason: null,
      },
    });

    broadcastCommentary(ball.matchId, {
      ballId: ball.id,
      seq: ball.seq,
      commentary: updatedCommentary.commentary,
    });
  } catch (error) {
    console.error("AI commentary generation failed:", error.message);

    if (commentaryRecord) {
      await prisma.ballCommentary.update({
        where: {
          id: commentaryRecord.id,
        },
        data: {
          status: "FAILED",
          failureReason: error.message.slice(0, 500),
        },
      }).catch((dbError) => {
        console.error("Failed to update commentary status:", dbError.message);
      });
    }
  }
}

module.exports = {
  createBallCommentary,
};
