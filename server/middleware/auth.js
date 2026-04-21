const jwt = require('jsonwebtoken');
const { db } = require('../db/index');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-in-production';

function signToken(userId, rememberMe = false) {
  return jwt.sign(
    { userId },
    JWT_SECRET,
    { expiresIn: rememberMe ? '30d' : '7d' }
  );
}

function cookieOptions(rememberMe = false) {
  return {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge:   (rememberMe ? 30 : 7) * 24 * 60 * 60 * 1000,
    path:     '/',
  };
}

async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.auth_token;
    if (!token) return res.status(401).json({ error: 'Not authenticated' });

    const payload = jwt.verify(token, JWT_SECRET);
    const user    = await db.getUserById(payload.userId);
    if (!user) return res.status(401).json({ error: 'User not found' });

    // Strip sensitive fields before attaching to request
    const { password_hash, reset_token, reset_token_expires, ...safeUser } = user;
    req.user = safeUser;
    next();
  } catch (err) {
    res.clearCookie('auth_token');
    return res.status(401).json({ error: 'Session expired — please log in again' });
  }
}

module.exports = { requireAuth, signToken, cookieOptions };
