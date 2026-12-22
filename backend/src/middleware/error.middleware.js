// Handle routes that do not exist
function notFound(req, res, next) {
  res.status(404).json({
    status: "error",
    message: "Route not found",
  });
}

// Handle application errors
function errorHandler(err, req, res, next) {
  console.error(err);

  const statusCode = err.statusCode || 500;

  const message =
    statusCode >= 500
      ? "Internal server error"
      : err.message || "Request failed";

  res.status(statusCode).json({
    status: "error",
    message,
  });
}

module.exports = {
  notFound,
  errorHandler,
};