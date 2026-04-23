const Joi = require('joi');

const createAttendanceSchema = Joi.object({
  employee_id: Joi.number().integer().positive().required(),
  date:        Joi.date().iso().required(),
  check_in:    Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).allow('', null),
  check_out:   Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).allow('', null),
  status:      Joi.string().valid('Present', 'Absent', 'Late', 'Half Day', 'Holiday').default('Present'),
});

const updateAttendanceSchema = Joi.object({
  check_in:  Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).allow('', null),
  check_out: Joi.string().pattern(/^\d{2}:\d{2}(:\d{2})?$/).allow('', null),
  status:    Joi.string().valid('Present', 'Absent', 'Late', 'Half Day', 'Holiday').required(),
});

const createDepartmentSchema = Joi.object({
  name:         Joi.string().max(100).required(),
  description:  Joi.string().max(500).allow('', null),
  manager_name: Joi.string().max(100).allow('', null),
});

const updateDepartmentSchema = Joi.object({
  name:         Joi.string().max(100).required(),
  description:  Joi.string().max(500).allow('', null),
  manager_name: Joi.string().max(100).allow('', null),
});

module.exports = {
  createAttendanceSchema,
  updateAttendanceSchema,
  createDepartmentSchema,
  updateDepartmentSchema,
};
