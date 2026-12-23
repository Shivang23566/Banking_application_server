const jwt = require('jsonwebtoken');
const AppError = require('../utils/appError');

/**
 * Verifies the Bearer JWT token and attaches `req.user = { id, email }`.
 */
function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Authentication required. Provide a Bearer token.', 401));
  }

  const token = authHeader.slice(7).trim();
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    return next(new AppError('Server JWT configuration error.', 500));
  }

  try {
    const decoded = jwt.verify(token, secret);
    req.user = {
      id: decoded.sub,
      email: decoded.email,
    };
    return next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Token has expired.', 401));
    }
    return next(new AppError('Invalid authentication token.', 401));
  }
}

module.exports = { authenticate };
