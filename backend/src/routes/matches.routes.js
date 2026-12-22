
const express = require("express");
const prisma = require("../config/database");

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
  const match = await prisma.match.findUnique({
    where: {
      slug: req.params.id,
    },
    select: {
      id: true,
    },
  });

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
  });

  res.status(200).json({
    balls,
  });
});


// POST /api/matches/:id/simulate
// Admin only
router.post(
  "/:id/simulate",
  authenticate,
  authorizeRoles("ADMIN"),
  async (req, res, next) => {
    try {
      const match = await prisma.match.findUnique({
        where: {
          slug: req.params.id,
        },
        select: {
          id: true,
        },
      });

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
