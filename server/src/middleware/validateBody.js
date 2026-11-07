const ApiError = require('../errors/ApiError');

function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      next(new ApiError(400, 'VALIDATION_ERROR', 'Request data is invalid.', details));
      return;
    }

    req.validatedBody = result.data;
    next();
  };
}

module.exports = validateBody;
