const prisma = require("../config/database");
const { createBallCommentary } = require("./commentary.service");

const RECOVERY_INTERVAL_MS = 60000;
const STALE_PENDING_MS = 120000;
const BATCH_SIZE = 10;

let recoveryTimer = null;
let isRecovering = false;
let isRunning = false;

async function recoverStaleCommentaries() {
  if (!isRunning || isRecovering) {
    return;
  }

  isRecovering = true;

  try {
    const records = await prisma.ballCommentary.findMany({
      where: {
        status: "PENDING",
        updatedAt: {
          lt: new Date(Date.now() - STALE_PENDING_MS),
        },
      },
      include: {
        ball: true,
      },
      orderBy: {
        updatedAt: "asc",
      },
      take: BATCH_SIZE,
    });

    for (const record of records) {
      if (!isRunning) {
        break;
      }

      await createBallCommentary(record.ball, {
        retryFailed: true,
      });
    }
  } catch (error) {
    console.error("Commentary recovery failed:", error.message);
  } finally {
    isRecovering = false;
  }
}

function startCommentaryRecovery() {
  if (isRunning) {
    return;
  }

  isRunning = true;

  void recoverStaleCommentaries();

  recoveryTimer = setInterval(recoverStaleCommentaries, RECOVERY_INTERVAL_MS);

  console.log("Commentary recovery started");
}

function stopCommentaryRecovery() {
  isRunning = false;

  if (recoveryTimer) {
    clearInterval(recoveryTimer);
    recoveryTimer = null;
  }
}

module.exports = {
  startCommentaryRecovery,
  stopCommentaryRecovery,
};
