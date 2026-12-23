const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../config/db');
const AppError = require('../utils/appError');

const SALT_ROUNDS = 10;

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

async function register({ name, email, password }) {
  const existing = await db.orm.public.User.where({ email }).first();
  if (existing) {
    throw new AppError('An account with this email already exists.', 409);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await db.orm.public.User.create({
    name,
    email,
    passwordHash,
  });

  const token = signToken(user);
  return { user: sanitizeUser(user), token };
}

async function login({ email, password }) {
  const user = await db.orm.public.User.where({ email }).first();
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signToken(user);
  return { user: sanitizeUser(user), token };
}

async function getProfile(userId) {
  const user = await db.orm.public.User.where({ id: userId }).first();
  if (!user) {
    throw new AppError('User not found.', 404);
  }
  return sanitizeUser(user);
}

module.exports = {
  register,
  login,
  getProfile,
};
