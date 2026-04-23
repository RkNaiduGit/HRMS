const Joi = require('joi');

const createSalarySchema = Joi.object({
  employee_id:     Joi.number().integer().positive().required(),
  month:           Joi.number().integer().min(1).max(12).required(),
  year:            Joi.number().integer().min(2000).max(2099).required(),
  basic:           Joi.number().min(0).required(),
  allowances:      Joi.number().min(0).default(0),
  deductions:      Joi.number().min(0).default(0),
  payment_status:  Joi.string().valid('Pending', 'Paid', 'On Hold').default('Pending'),
});

const updateSalarySchema = Joi.object({
  basic:          Joi.number().min(0).required(),
  allowances:     Joi.number().min(0).default(0),
  deductions:     Joi.number().min(0).default(0),
  payment_status: Joi.string().valid('Pending', 'Paid', 'On Hold').required(),
});

module.exports = { createSalarySchema, updateSalarySchema };
