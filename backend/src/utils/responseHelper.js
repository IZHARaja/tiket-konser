'use strict';

const successResponse = (res, status, message, data = null) => {
  const body = { success: true, message };
  if (data !== null) body.data = data;
  return res.status(status).json(body);
};

const errorResponse = (res, status, message, errors = null) => {
  const body = { success: false, message };
  if (errors !== null) body.errors = errors;
  return res.status(status).json(body);
};

module.exports = { successResponse, errorResponse };
