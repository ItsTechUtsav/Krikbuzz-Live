const prisma = require("../config/database");
const { moderateChatMessage } = require("./gemini.service");
const { broadcastChatMessage } = require("./websocket.service");
const { findMatchByIdOrSlug } = require("./match.service");

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function createChatMessage(userId, matchSlug, text) {
  if (typeof text !== "string" || !text.trim()) {
    throw createError("Message text is required", 400);
  }

  const cleanText = text.trim();

  const match = await findMatchByIdOrSlug(matchSlug);

  if (!match) {
    throw createError("Match not found", 404);
  }

  const allowed = await moderateChatMessage(cleanText);

  if (!allowed) {
    throw createError("Message blocked by AI moderation", 422);
  }

  const message = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM "Match"
      WHERE id = ${match.id}::uuid
      FOR UPDATE
    `;

    const currentMatch = await tx.match.findUnique({
      where: {
        id: match.id,
      },
      select: {
        cycleNumber: true,
      },
    });

    if (!currentMatch || currentMatch.cycleNumber !== match.cycleNumber) {
      throw createError(
        "Match has changed. Please send your message again.",
        409,
      );
    }

    return tx.chatMessage.create({
      data: {
        userId,
        matchId: match.id,
        cycleNumber: match.cycleNumber,
        text: cleanText,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });
  });

  broadcastChatMessage(match.id, message);

  return message;
}

async function getChatMessages(matchSlug) {
  const match = await findMatchByIdOrSlug(matchSlug);

  if (!match) {
    throw createError("Match not found", 404);
  }

  const messages = await prisma.chatMessage.findMany({
    where: {
      matchId: match.id,
      cycleNumber: match.cycleNumber,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 50,
    include: {
      user: {
        select: {
          id: true,
          name: true,
        },
      },
    },
  });

  return messages.reverse();
}

module.exports = {
  createChatMessage,
  getChatMessages,
};
