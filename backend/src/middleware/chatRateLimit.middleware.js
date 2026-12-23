
const messageRequests = new Map();

function chatRateLimit(req, res, next) {
  const userId = req.user.id;
  const now = Date.now();
  const windowMs = 10 * 1000;
  const maxMessages = 5;

  const recentRequests = (messageRequests.get(userId) || [])
    .filter((timestamp) => now - timestamp < windowMs);

  if (recentRequests.length >= maxMessages) {
    return res.status(429).json({
      status: "error",
      message: "Too many messages. Please try again later.",
    });
  }

  recentRequests.push(now);
  messageRequests.set(userId, recentRequests);

  next();
}

module.exports = chatRateLimit;
