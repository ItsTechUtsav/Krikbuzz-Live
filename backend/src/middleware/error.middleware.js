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

  res.status(err.statusCode || 500).json({
    status: "error",
    message: err.message || "Internal server error",
  });
}

module.exports = {
  notFound,
  errorHandler,
};