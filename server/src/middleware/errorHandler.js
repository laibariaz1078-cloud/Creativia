function errorHandler(error, _req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  const duplicateEmail = error.code === 11000 && error.keyPattern?.email;
  const status = duplicateEmail
    ? 409
    : Number.isInteger(error.status) && error.status >= 400 && error.status <= 599
      ? error.status
      : 500;
  let message = 'An unexpected server error occurred.';

  if (status === 400) message = 'Invalid JSON request body.';
  if (status === 403) message = 'Origin is not allowed by CORS.';
  if (status === 409) message = 'An account with this email already exists.';
  if (status === 404) message = 'Route not found.';
  if (status === 413) message = 'Request body is too large.';
  if (error.code === 'DATABASE_UNAVAILABLE') message = 'Database is currently unavailable.';

  if (status === 500) {
    console.error(`Unhandled request error (${error.name || 'Error'}).`);
  }

  res.status(error.code === 'DATABASE_UNAVAILABLE' ? 503 : status).json({
    error: {
      code: duplicateEmail ? 'EMAIL_IN_USE' : (typeof error.code === 'string' ? error.code : 'REQUEST_FAILED'),
      message: error.publicMessage || message,
      ...(error.details ? { details: error.details } : {}),
    },
  });
}

module.exports = errorHandler;
