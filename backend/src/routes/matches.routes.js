const express = require("express");
const prisma = require("../config/database");
const { submitPrediction } = require("../services/prediction.service");
const {
  createChatMessage,
  getChatMessages,
} = require("../services/chat.service");
const chatRateLimit = require("../middleware/chatRateLimit.middleware");
const { askMatch } = require("../services/ask.service");
const { findMatchByIdOrSlug } = require("../services/match.service");
const {
  getMatchHistory,
  getMatchHistoryDetails,
} = require("../services/matchHistory.service");

const {
  authenticate,
  authorizeRoles,
  optionalAuthenticate,
} = require("../middleware/auth.middleware");

const { simulateBall } = require("../services/simulator.service");
const { getInningsSummary } = require("../services/inningsSummary.service");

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
      cycleNumber: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });

  res.status(200).json({
    matches,
  });
});

// GET /api/matches/:id/history
router.get("/:id/history", async (req, res, next) => {
  try {
    const before =
      req.query.before === undefined ? null : Number(req.query.before);

    const result = await getMatchHistory(req.params.id, before);

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

// GET /api/matches/:id/history/:cycleNumber
router.get("/:id/history/:cycleNumber", async (req, res, next) => {
  try {
    const cycleNumber = Number(req.params.cycleNumber);

    const result = await getMatchHistoryDetails(req.params.id, cycleNumber);

    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
});

// GET /api/matches/:id/innings/:inningsId/summary
router.get("/:id/innings/:inningsId/summary", async (req, res, next) => {
  try {
    const { id, inningsId } = req.params;

    // Validate innings UUID
    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidPattern.test(inningsId)) {
      return res.status(400).json({
        message: "Invalid innings ID",
      });
    }

    // Verify match exists
    const match = await findMatchByIdOrSlug(id);

    if (!match) {
      return res.status(404).json({
        message: "Match not found",
      });
    }

    // Verify innings belongs to the requested match
    const innings = await prisma.innings.findFirst({
      where: {
        id: inningsId,
        matchId: match.id,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!innings) {
      return res.status(404).json({
        message: "Innings not found",
      });
    }

    const summary = await getInningsSummary(innings.id);

    return res.status(200).json({
      inningsStatus: innings.status,
      summary,
    });
  } catch (error) {
    next(error);
  }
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

  const currentCycleOnly = req.query.currentCycle === "true" && since === 0;

  const ballQuery = {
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
      innings: {
        select: {
          inningsNumber: true,
          cycleNumber: true,
          battingTeam: true,
          bowlingTeam: true,
        },
      },
      commentary: {
        select: {
          commentary: true,
          status: true,
        },
      },
    },
  };

  let balls = await prisma.ball.findMany({
    ...ballQuery,
    where: {
      ...ballQuery.where,
      ...(currentCycleOnly
        ? { innings: { cycleNumber: match.cycleNumber } }
        : {}),
    },
  });

  if (currentCycleOnly && balls.length === 0 && match.cycleNumber > 1) {
    balls = await prisma.ball.findMany({
      ...ballQuery,
      where: {
        ...ballQuery.where,
        innings: {
          cycleNumber: match.cycleNumber - 1,
        },
      },
    });
  }

  // Return only successfully generated commentary
  const formattedBalls = balls.map((ball) => {
    const { commentary, innings, ...ballData } = ball;

    return {
      ...ballData,
      inningsNumber: innings.inningsNumber,
      cycleNumber: innings.cycleNumber,
      battingTeam: innings.battingTeam,
      bowlingTeam: innings.bowlingTeam,
      commentary:
        commentary?.status === "COMPLETED" ? commentary.commentary : null,
    };
  });

  res.status(200).json({
    balls: formattedBalls,
  });
});

// GET /api/matches/:id/predictions/window
// Return the available prediction window and user's selection
router.get(
  "/:id/predictions/window",
  optionalAuthenticate,
  async (req, res, next) => {
    try {
      const match = await findMatchByIdOrSlug(req.params.id);

      if (!match) {
        return res.status(404).json({
          message: "Match not found",
        });
      }

      // Find an open over in the active match cycle
      const openOver = await prisma.overState.findFirst({
        where: {
          status: "OPEN",
          innings: {
            matchId: match.id,
            cycleNumber: match.cycleNumber,
            inningsNumber: match.currentInnings,
            status: "IN_PROGRESS",
          },
        },
        orderBy: {
          overNumber: "asc",
        },
        include: {
          innings: {
            select: {
              id: true,
              inningsNumber: true,
              cycleNumber: true,
            },
          },
        },
      });

      // No prediction window is currently available
      if (!openOver || match.status !== "LIVE") {
        return res.status(200).json({
          window: null,
        });
      }

      let selectedBucket = null;

      // Retrieve the authenticated user's existing prediction
      if (req.user) {
        const prediction = await prisma.prediction.findUnique({
          where: {
            userId_inningsId_overNumber: {
              userId: req.user.id,
              inningsId: openOver.inningsId,
              overNumber: openOver.overNumber,
            },
          },
          select: {
            bucket: true,
          },
        });

        const bucketLabels = {
          ZERO_TO_FIVE: "0-5",
          SIX_TO_TEN: "6-10",
          ELEVEN_PLUS: "11+",
        };

        if (prediction) {
          selectedBucket = bucketLabels[prediction.bucket] ?? null;
        }
      }

      res.status(200).json({
        window: {
          cycleNumber: openOver.innings.cycleNumber,
          inningsId: openOver.inningsId,
          innings: openOver.innings.inningsNumber,
          over: openOver.overNumber,
          displayOver: openOver.overNumber + 1,
          status: openOver.status,
          selectedBucket,
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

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
        bucket,
      );

      res.status(201).json({ prediction });
    } catch (error) {
      next(error);
    }
  },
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

      const message = await createChatMessage(req.user.id, req.params.id, text);

      res.status(201).json({
        message,
      });
    } catch (error) {
      next(error);
    }
  },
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

    const userMap = new Map(users.map((user) => [user.id, user.name]));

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
  },
);

module.exports = router;
