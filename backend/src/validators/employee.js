const Joi = require('joi');

const createEmployeeSchema = Joi.object({
  emp_code:      Joi.string().max(20).required(),
  first_name:    Joi.string().max(50).required(),
  last_name:     Joi.string().max(50).required(),
  email:         Joi.string().email().required(),
  phone:         Joi.string().max(20).allow('', null),
  national_id:   Joi.string().max(50).allow('', null),
  department_id: Joi.number().integer().positive().allow(null),
  position:      Joi.string().max(100).allow('', null),
  salary:        Joi.number().min(0).allow(null),
  join_date:     Joi.date().iso().allow(null),
  status:        Joi.string().valid('Active', 'Inactive', 'On Leave').default('Active'),
});

const updateEmployeeSchema = Joi.object({
  emp_code:      Joi.string().max(20).required(),
  first_name:    Joi.string().max(50).required(),
  last_name:     Joi.string().max(50).required(),
  email:         Joi.string().email().required(),
  phone:         Joi.string().max(20).allow('', null),
  national_id:   Joi.string().max(50).allow('', null),
  department_id: Joi.number().integer().positive().allow(null),
  position:      Joi.string().max(100).allow('', null),
  salary:        Joi.number().min(0).allow(null),
  join_date:     Joi.date().iso().allow(null),
  status:        Joi.string().valid('Active', 'Inactive', 'On Leave').required(),
});

module.exports = { createEmployeeSchema, updateEmployeeSchema };
