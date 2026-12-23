
const prisma = require("../config/database");
const { moderateChatMessage } = require("./gemini.service");
const { broadcastChatMessage } = require("./websocket.service");

// Create an application error with an HTTP status
function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

// Moderate and save a fan chat message
async function createChatMessage(userId, matchSlug, text) {
  if (typeof text !== "string" || !text.trim()) {
    throw createError("Message text is required", 400);
  }

  const cleanText = text.trim();

  const match = await prisma.match.findUnique({
    where: { slug: matchSlug },
    select: { id: true },
  });

  if (!match) {
    throw createError("Match not found", 404);
  }

  // Check the message before saving it
  const allowed = await moderateChatMessage(cleanText);

  if (!allowed) {
    throw createError("Message blocked by AI moderation", 422);
  }

  // Save only approved messages
  const message = await prisma.chatMessage.create({
    data: {
      userId,
      matchId: match.id,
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
  broadcastChatMessage(match.id, message);

  return message;
}


// Get recent chat messages for a match
async function getChatMessages(matchSlug) {
  const match = await prisma.match.findUnique({
    where: { slug: matchSlug },
    select: { id: true },
  });

  if (!match) {
    throw createError("Match not found", 404);
  }

  const messages = await prisma.chatMessage.findMany({
    where: {
      matchId: match.id,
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
