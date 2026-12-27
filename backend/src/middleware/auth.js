const jwt = require('jsonwebtoken');
const env = require('../config/env');
const store = require('../services/store');

function signToken(user) {
  return jwt.sign(
    { sub: user.id, email: user.email, name: user.name },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

function verifyToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please log in.' });
    }
    const payload = verifyToken(token);
    const user = await store.findUserById(payload.sub);
    if (!user) {
      return res.status(401).json({ error: 'Invalid session. Please log in again.' });
    }
    req.user = store.publicUser(user);
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token.' });
  }
}

async function socketAuth(socket, next) {
  try {
    const token =
      socket.handshake.auth?.token ||
      (socket.handshake.headers?.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return next(new Error('Authentication token required'));
    }
    const payload = verifyToken(token);
    const user = await store.findUserById(payload.sub);
    if (!user) {
      return next(new Error('User not found'));
    }
    socket.user = store.publicUser(user);
    next();
  } catch {
    next(new Error('Invalid or expired authentication token'));
  }
}

module.exports = { signToken, verifyToken, requireAuth, socketAuth };
