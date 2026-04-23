const Joi = require('joi');

const loginSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'A valid email address is required.',
    'any.required': 'Email is required.',
  }),
  password: Joi.string().min(1).required().messages({
    'any.required': 'Password is required.',
  }),
});

module.exports = { loginSchema };
