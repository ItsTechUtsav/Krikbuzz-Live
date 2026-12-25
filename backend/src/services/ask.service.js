
const prisma = require("../config/database");
const { generateAIResponse } = require("./gemini.service");
const { findMatchByIdOrSlug } = require("./match.service");

// Identify which match statistic the fan is asking about
function identifyQuestion(question) {
  const text = question.toLowerCase();

  if (
    text.includes("top scorer") ||
    text.includes("most runs") ||
    text.includes("highest scorer")
  ) {
    return "TOP_SCORER";
  }

  if (
    text.includes("total runs") ||
    text.includes("how many runs") ||
    text.includes("current score") ||
    text.includes("team score")
  ) {
    return "TOTAL_RUNS";
  }

  if (
    text.includes("how many wickets") ||
    text.includes("wickets fallen") ||
    text.includes("wickets lost")
  ) {
    return "WICKETS";
  }

  return null;
}

// Answer a fan question using verified match data
async function askMatch(matchSlug, question) {
  if (
    typeof question !== "string" ||
    !question.trim() ||
    question.trim().length > 500
  ) {
    const error = new Error(
      question?.length > 500
        ? "Question must not exceed 500 characters"
        : "Question is required"
    );
    error.statusCode = 400;
    throw error;
  }

  const match = await findMatchByIdOrSlug(matchSlug);

  if (!match) {
    const error = new Error("Match not found");
    error.statusCode = 404;
    throw error;
  }

  const questionType = identifyQuestion(question);

  if (!questionType) {
    return {
      answer: "Sorry, I don't have enough match data to answer that question.",
    };
  }

  const innings = await prisma.innings.findFirst({
    where: {
      matchId: match.id,
      cycleNumber: match.cycleNumber,
      inningsNumber: match.currentInnings,
    },
    select: {
      id: true,
      battingTeam: true,
      inningsNumber: true,
    },
  });

  if (!innings) {
    return {
      answer: "No innings data is currently available.",
    };
  }

  let verifiedData;

  if (questionType === "TOP_SCORER") {
    const scores = await prisma.ball.groupBy({
      by: ["batterName"],
      where: {
        inningsId: innings.id,
      },
      _sum: {
        batterRuns: true,
      },
      orderBy: {
        _sum: {
          batterRuns: "desc",
        },
      },
      take: 1,
    });

    if (!scores.length) {
      return {
        answer: "No batting data is available yet.",
      };
    }

    verifiedData = {
      battingTeam: innings.battingTeam,
      topScorer: scores[0].batterName,
      runs: scores[0]._sum.batterRuns || 0,
    };
  }

  if (questionType === "TOTAL_RUNS") {
    const result = await prisma.ball.aggregate({
      where: {
        inningsId: innings.id,
      },
      _sum: {
        totalRuns: true,
      },
    });

    verifiedData = {
      battingTeam: innings.battingTeam,
      totalRuns: result._sum.totalRuns || 0,
    };
  }

  if (questionType === "WICKETS") {
    const result = await prisma.ball.aggregate({
      where: {
        inningsId: innings.id,
      },
      _sum: {
        wickets: true,
      },
    });

    verifiedData = {
      battingTeam: innings.battingTeam,
      wickets: result._sum.wickets || 0,
    };
  }

  const prompt = [
    "You are an assistant for a live cricket match.",
    "Convert the verified match data below into one short, natural answer.",
    "Use only the supplied data.",
    "Never invent statistics, player names, or match events.",
    "Do not add information that is not present in the data.",
    "Return only the answer.",
    "",
    `Verified match data: ${JSON.stringify(verifiedData)}`,
  ].join("\n");

  const answer = await generateAIResponse(prompt);

  if (!answer || !answer.trim()) {
    throw new Error("AI returned an empty answer");
  }

  return {
    answer: answer.trim(),
  };
}

module.exports = {
  askMatch,
};
