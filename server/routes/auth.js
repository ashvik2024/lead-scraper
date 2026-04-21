const express    = require('express');
const bcrypt     = require('bcryptjs');
const crypto     = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { db }     = require('../db/index');
const { requireAuth, signToken, cookieOptions } = require('../middleware/auth');
const { sendPasswordReset, sendWelcome } = require('../utils/email');

const router = express.Router();

// ── Validation helpers ────────────────────────────────────────────────────────

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function validatePassword(pw) {
  return typeof pw === 'string' && pw.length >= 8;
}

function sanitize(str, maxLen = 200) {
  return String(str || '').trim().slice(0, maxLen);
}

function safeUser(user) {
  if (!user) return null;
  const { password_hash, reset_token, reset_token_expires, ...rest } = user;
  return rest;
}

// ── POST /api/auth/register ───────────────────────────────────────────────────

router.post('/register', async (req, res, next) => {
  try {
    const email    = sanitize(req.body.email).toLowerCase();
    const password = req.body.password;
    const name     = sanitize(req.body.name, 100);

    if (!validateEmail(email))    return res.status(400).json({ error: 'Invalid email address' });
    if (!validatePassword(password)) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const existing = await db.getUserByEmail(email);
    if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

    const hash = await bcrypt.hash(password, 12);
    const user = {
      id:                  uuidv4(),
      email,
      name:                name || email.split('@')[0],
      password_hash:       hash,
      google_id:           null,
      avatar:              null,
      email_verified:      false,
      reset_token:         null,
      reset_token_expires: null,
      created_at:          Date.now(),
    };

    await db.createUser(user);
    sendWelcome(user.email, user.name).catch(() => {});

    const token = signToken(user.id, !!req.body.rememberMe);
    res.cookie('auth_token', token, cookieOptions(!!req.body.rememberMe));
    res.status(201).json({ user: safeUser(user) });
  } catch (e) { next(e); }
});

// ── POST /api/auth/login ──────────────────────────────────────────────────────

router.post('/login', async (req, res, next) => {
  try {
    const email      = sanitize(req.body.email).toLowerCase();
    const password   = req.body.password;
    const rememberMe = !!req.body.rememberMe;

    if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

    const user = await db.getUserByEmail(email);
    if (!user || !user.password_hash) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

    const token = signToken(user.id, rememberMe);
    res.cookie('auth_token', token, cookieOptions(rememberMe));
    res.json({ user: safeUser(user) });
  } catch (e) { next(e); }
});

// ── POST /api/auth/logout ─────────────────────────────────────────────────────

router.post('/logout', (req, res) => {
  res.clearCookie('auth_token', {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path:     '/',
  });
  res.json({ success: true });
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────────

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// ── POST /api/auth/forgot-password ────────────────────────────────────────────

router.post('/forgot-password', async (req, res, next) => {
  try {
    const email = sanitize(req.body.email).toLowerCase();
    if (!validateEmail(email)) return res.status(400).json({ error: 'Invalid email address' });

    const user = await db.getUserByEmail(email);

    // Always return success to prevent email enumeration
    if (!user) return res.json({ success: true });

    const token   = crypto.randomBytes(32).toString('hex');
    const expires = Date.now() + 60 * 60 * 1000; // 1 hour

    await db.updateUser(user.id, { reset_token: token, reset_token_expires: expires });

    const appUrl  = process.env.APP_URL || 'http://localhost:5173';
    const resetUrl = `${appUrl}/reset-password?token=${token}`;

    await sendPasswordReset(email, resetUrl);

    res.json({ success: true });
  } catch (e) { next(e); }
});

// ── POST /api/auth/reset-password ─────────────────────────────────────────────

router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token) return res.status(400).json({ error: 'Reset token is required' });
    if (!validatePassword(password)) return res.status(400).json({ error: 'Password must be at least 8 characters' });

    const user = await db.getUserByResetToken(sanitize(token, 128));
    if (!user) return res.status(400).json({ error: 'Invalid or expired reset link' });
    if (!user.reset_token_expires || Date.now() > user.reset_token_expires) {
      return res.status(400).json({ error: 'Reset link has expired. Please request a new one.' });
    }

    const hash = await bcrypt.hash(password, 12);
    await db.updateUser(user.id, {
      password_hash:       hash,
      reset_token:         null,
      reset_token_expires: null,
    });

    res.json({ success: true });
  } catch (e) { next(e); }
});

// ── GET /api/auth/google ──────────────────────────────────────────────────────

router.get('/google', (req, res) => {
  const clientId    = process.env.GOOGLE_CLIENT_ID;
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL ||
    `${process.env.APP_URL || 'http://localhost:3001'}/api/auth/google/callback`;

  if (!clientId) {
    return res.status(501).json({ error: 'Google OAuth is not configured on this server' });
  }

  const params = new URLSearchParams({
    client_id:     clientId,
    redirect_uri:  callbackUrl,
    response_type: 'code',
    scope:         'openid email profile',
    access_type:   'online',
    prompt:        'select_account',
    state:         req.query.rememberMe ? '1' : '0',
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

// ── GET /api/auth/google/callback ─────────────────────────────────────────────

router.get('/google/callback', async (req, res, next) => {
  try {
    const { code, state, error } = req.query;
    const frontendUrl = process.env.FRONTEND_URL ||
      (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173');

    if (error || !code) {
      return res.redirect(`${frontendUrl}/login?error=google_denied`);
    }

    const clientId     = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const callbackUrl  = process.env.GOOGLE_CALLBACK_URL ||
      `${process.env.APP_URL || 'http://localhost:3001'}/api/auth/google/callback`;

    // Exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:    new URLSearchParams({
        code,
        client_id:     clientId,
        client_secret: clientSecret,
        redirect_uri:  callbackUrl,
        grant_type:    'authorization_code',
      }),
    });

    if (!tokenRes.ok) throw new Error('Failed to exchange Google token');
    const tokens = await tokenRes.json();

    // Fetch profile from Google
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!profileRes.ok) throw new Error('Failed to fetch Google profile');
    const profile = await profileRes.json();

    // Find or create user
    let user = await db.getUserByGoogleId(profile.id);
    if (!user) {
      user = await db.getUserByEmail(profile.email.toLowerCase());
      if (user) {
        // Link Google ID to existing email account
        user = await db.updateUser(user.id, {
          google_id: profile.id,
          avatar:    profile.picture || user.avatar,
        });
      } else {
        // Brand new user via Google
        user = {
          id:                  uuidv4(),
          email:               profile.email.toLowerCase(),
          name:                profile.name || profile.email.split('@')[0],
          password_hash:       null,
          google_id:           profile.id,
          avatar:              profile.picture || null,
          email_verified:      true,
          reset_token:         null,
          reset_token_expires: null,
          created_at:          Date.now(),
        };
        await db.createUser(user);
      }
    }

    const rememberMe = state === '1';
    const token = signToken(user.id, rememberMe);
    res.cookie('auth_token', token, cookieOptions(rememberMe));
    res.redirect(`${frontendUrl}/dashboard`);
  } catch (e) {
    console.error('Google OAuth error:', e.message);
    const frontendUrl = process.env.FRONTEND_URL ||
      (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5173');
    res.redirect(`${frontendUrl}/login?error=google_failed`);
  }
});

// ── PATCH /api/auth/profile ───────────────────────────────────────────────────

router.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const name = sanitize(req.body.name, 100);
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const updated = await db.updateUser(req.user.id, { name });
    res.json({ user: safeUser(updated) });
  } catch (e) { next(e); }
});

module.exports = router;
