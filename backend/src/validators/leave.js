const Joi = require('joi');

const applyLeaveSchema = Joi.object({
  employee_id: Joi.number().integer().positive().allow(null),
  leave_type:  Joi.string()
    .valid('Annual', 'Sick', 'Casual', 'Maternity', 'Paternity', 'Emergency', 'Unpaid')
    .required(),
  from_date: Joi.date().iso().required(),
  to_date:   Joi.date().iso().min(Joi.ref('from_date')).required().messages({
    'date.min': 'End date must be on or after start date.',
  }),
  reason: Joi.string().max(1000).allow('', null),
});

const updateLeaveSchema = Joi.object({
  status:     Joi.string().valid('Pending', 'Approved', 'Rejected').required(),
  leave_type: Joi.string()
    .valid('Annual', 'Sick', 'Casual', 'Maternity', 'Paternity', 'Emergency', 'Unpaid')
    .required(),
  from_date: Joi.date().iso().required(),
  to_date:   Joi.date().iso().min(Joi.ref('from_date')).required().messages({
    'date.min': 'End date must be on or after start date.',
  }),
  reason: Joi.string().max(1000).allow('', null),
});

const patchLeaveStatusSchema = Joi.object({
  status: Joi.string().valid('Approved', 'Rejected').required().messages({
    'any.only': 'Status must be either Approved or Rejected.',
    'any.required': 'Status is required.',
  }),
});

module.exports = { applyLeaveSchema, updateLeaveSchema, patchLeaveStatusSchema };
