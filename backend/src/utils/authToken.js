'use strict';

function parseBearerUser(req) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;

  try {
    return JSON.parse(Buffer.from(auth.slice(7), 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

function isAdminUser(user) {
  return user?.role === 'admin';
}

function isScannerUser(user) {
  return user?.role === 'scanner';
}

function hasScannerAccess(user) {
  return isAdminUser(user) || isScannerUser(user);
}

module.exports = { parseBearerUser, isAdminUser, isScannerUser, hasScannerAccess };