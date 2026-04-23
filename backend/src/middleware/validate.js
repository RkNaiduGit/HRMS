/**
 * Generic Joi validation middleware factory.
 * Usage: router.post('/route', validate(schema), handler)
 *
 * Validates req.body against the provided Joi schema.
 * Returns 422 Unprocessable Entity on validation failure with all error details.
 */
function validate(schema) {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.body, {
      abortEarly: false,      // collect ALL errors, not just the first
      stripUnknown: true,     // strip unknown fields for safety
      convert: true,          // coerce types (e.g., string "123" → number)
    });

    if (error) {
      const details = error.details.map((d) => ({
        field: d.path.join('.'),
        message: d.message.replace(/['"]/g, ''),
      }));
      return res.status(422).json({
        message: 'Validation failed.',
        errors: details,
      });
    }

    req.body = value; // replace body with sanitized+coerced value
    next();
  };
}

module.exports = validate;
