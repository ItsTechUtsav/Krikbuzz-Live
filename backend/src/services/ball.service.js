
const prisma = require("../config/database");

// Get the next sequence number for a match
async function getNextSequence(matchId) {
  const lastBall = await prisma.ball.findFirst({
    where: {
      matchId,
    },
    orderBy: {
      seq: "desc",
    },
    select: {
      seq: true,
    },
  });

  return lastBall ? lastBall.seq + 1 : 1;
}

// Create and save a new ball
async function createBall(matchId, ballData) {
  const innings = await prisma.innings.findFirst({
    where: {
      matchId,
      status: "IN_PROGRESS",
    },
  });

  if (!innings) {
    throw new Error("No active innings found");
  }

  const legalBalls = await prisma.ball.count({
    where: {
      inningsId: innings.id,
      isLegal: true,
    },
  });

  const overNumber = Math.floor(legalBalls / 6);
  const seq = await getNextSequence(matchId);

  const ball = await prisma.ball.create({
    data: {
      matchId,
      inningsId: innings.id,
      seq,
      overNumber,
      ...ballData,
    },
  });

  return ball;
}

module.exports = {
  getNextSequence,
  createBall,
};
