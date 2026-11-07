class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.publicMessage = message;
    this.details = details;
  }
}

module.exports = ApiError;
