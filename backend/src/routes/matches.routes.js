
const express = require("express");
const prisma = require("../config/database");
const { submitPrediction } = require("../services/prediction.service");
const { createChatMessage, getChatMessages, } = require("../services/chat.service");
const chatRateLimit = require("../middleware/chatRateLimit.middleware");
const { askMatch } = require("../services/ask.service");
const { findMatchByIdOrSlug } = require("../services/match.service");

const {
  authenticate,
  authorizeRoles,
} = require("../middleware/auth.middleware");

const { simulateBall } = require("../services/simulator.service");

const router = express.Router();



// GET /api/matches
router.get("/", async (req, res) => {
  const matches = await prisma.match.findMany({
    select: {
      id: true,
      slug: true,
      teamA: true,
      teamB: true,
      status: true,
      currentInnings: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  res.status(200).json({
    matches,
  });
});


// GET /api/matches/:id/balls?since=<seq>
router.get("/:id/balls", async (req, res) => {
  const match = await findMatchByIdOrSlug(req.params.id);

  if (!match) {
    return res.status(404).json({
      status: "error",
      message: "Match not found",
    });
  }

  const since = Number(req.query.since || 0);

  if (!Number.isSafeInteger(since) || since < 0) {
    return res.status(400).json({
      status: "error",
      message: "since must be a non-negative integer",
    });
  }

  const balls = await prisma.ball.findMany({
    where: {
      matchId: match.id,
      seq: {
        gt: since,
      },
    },
    orderBy: {
      seq: "asc",
    },
    include: {
      commentary: {
        select: {
          commentary: true,
          status: true,
        },
      },
    },
  });

  // Return only successfully generated commentary
  const formattedBalls = balls.map((ball) => {
    const { commentary, ...ballData } = ball;

    return {
      ...ballData,
      commentary:
        commentary?.status === "COMPLETED"
          ? commentary.commentary
          : null,
    };
  });

  res.status(200).json({
    balls: formattedBalls,
  });
});


// POST /api/matches/:id/predictions
// Authenticated fans submit one prediction per over
router.post(
  "/:id/predictions",
  authenticate,
  authorizeRoles("FAN"),
  async (req, res, next) => {
    try {
      const { innings, over, bucket } = req.body || {};

      const prediction = await submitPrediction(
        req.user.id,
        req.params.id,
        innings,
        over,
        bucket
      );

      res.status(201).json({ prediction });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/matches/:id/chat
// Get the latest 50 chat messages
router.get("/:id/chat", async (req, res, next) => {
  try {
    const messages = await getChatMessages(req.params.id);

    res.status(200).json({
      messages,
    });
  } catch (error) {
    next(error);
  }
});

// POST /api/matches/:id/chat
// Authenticated fans send moderated chat messages
router.post(
  "/:id/chat",
  authenticate,
  authorizeRoles("FAN"),
  chatRateLimit,
  async (req, res, next) => {
    try {
      const { text } = req.body || {};

      const message = await createChatMessage(
        req.user.id,
        req.params.id,
        text
      );

      res.status(201).json({
        message,
      });
    } catch (error) {
      next(error);
    }
  }
);


// POST /api/matches/:id/ask
// Answer fan questions using verified match data
router.post("/:id/ask", async (req, res, next) => {
  try {
    const { question } = req.body || {};

    const result = await askMatch(req.params.id, question);

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});




// GET /api/matches/:id/leaderboard
router.get("/:id/leaderboard", async (req, res, next) => {
  try {
    const match = await findMatchByIdOrSlug(req.params.id);

    if (!match) {
      return res.status(404).json({
        status: "error",
        message: "Match not found",
      });
    }

    const scores = await prisma.prediction.groupBy({
      by: ["userId"],
      where: {
        matchId: match.id,
      },
      _sum: {
        points: true,
      },
      orderBy: {
        _sum: {
          points: "desc",
        },
      },
    });

    const users = await prisma.user.findMany({
      where: {
        id: {
          in: scores.map((score) => score.userId),
        },
      },
      select: {
        id: true,
        name: true,
      },
    });

    const userMap = new Map(
      users.map((user) => [user.id, user.name])
    );

    let rank = 0;
    let previousPoints = null;

    const leaderboard = scores.map((score, index) => {
      const points = score._sum.points || 0;

      if (points !== previousPoints) {
        rank = index + 1;
      }

      previousPoints = points;

      return {
        rank,
        userId: score.userId,
        name: userMap.get(score.userId) || "Unknown",
        points,
      };
    });

    res.status(200).json({
      leaderboard,
    });
  } catch (error) {
    next(error);
  }
});




// POST /api/matches/:id/simulate
// Admin only
router.post(
  "/:id/simulate",
  authenticate,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const match = await findMatchByIdOrSlug(req.params.id);

      if (!match) {
        return res.status(404).json({
          status: "error",
          message: "Match not found",
        });
      }

      const ball = await simulateBall(match.id);

      res.status(201).json({
        ball,
      });
    } catch (error) {
      next(error);
    }
  }
);


module.exports = router;
