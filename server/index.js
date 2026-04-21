require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const express      = require('express');
const cors         = require('cors');
const path         = require('path');
const fs           = require('fs');
const cookieParser = require('cookie-parser');
const rateLimit    = require('express-rate-limit');

const { initDb }     = require('./db/index');
const authRouter     = require('./routes/auth');
const jobsRouter     = require('./routes/jobs');
const leadsRouter    = require('./routes/leads');
const sheetsRouter   = require('./routes/sheets');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Allowed origins ───────────────────────────────────────────────────────────

const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:4173',
  process.env.FRONTEND_URL,
].filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    cb(null, true); // permissive in dev; tighten via FRONTEND_URL in prod
  },
  methods:          ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders:   ['Content-Type', 'Authorization'],
  credentials:      true, // required for HTTP-only cookie auth
}));

// ── Core middleware ───────────────────────────────────────────────────────────

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ── Security headers ──────────────────────────────────────────────────────────

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options',  'nosniff');
  res.setHeader('X-Frame-Options',         'DENY');
  res.setHeader('X-XSS-Protection',        '1; mode=block');
  res.setHeader('Referrer-Policy',         'strict-origin-when-cross-origin');
  next();
});

// ── Rate limiting ─────────────────────────────────────────────────────────────

const authLimiter = rateLimit({
  windowMs:         15 * 60 * 1000, // 15 minutes
  max:              20,
  message:          { error: 'Too many attempts — please try again in 15 minutes' },
  standardHeaders:  true,
  legacyHeaders:    false,
  skipSuccessfulRequests: true,
});

const apiLimiter = rateLimit({
  windowMs:        60 * 1000,  // 1 minute
  max:             200,
  standardHeaders: true,
  legacyHeaders:   false,
});

app.use('/api/auth/login',           authLimiter);
app.use('/api/auth/register',        authLimiter);
app.use('/api/auth/forgot-password', authLimiter);
app.use('/api',                      apiLimiter);

// ── Routes ────────────────────────────────────────────────────────────────────

app.use('/api/auth',   authRouter);
app.use('/api/jobs',   jobsRouter);
app.use('/api/leads',  leadsRouter);
app.use('/api/sheets', sheetsRouter);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now(), env: process.env.NODE_ENV || 'development' });
});

// ── Serve built frontend in production ────────────────────────────────────────

const frontendDist = path.join(__dirname, '..', 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('*', (req, res) => res.sendFile(path.join(frontendDist, 'index.html')));
}

// ── Global error handler ──────────────────────────────────────────────────────

app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error(err.stack);
  // Never expose internal error details in production
  const message = process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : (err.message || 'Internal server error');
  res.status(500).json({ error: message });
});

// ── Start ─────────────────────────────────────────────────────────────────────

initDb()
  .then(() => {
    app.listen(PORT, () => {
      const isProd = fs.existsSync(frontendDist);
      console.log(`\n  Contact Finder API  →  http://localhost:${PORT}`);
      if (isProd) {
        console.log(`  Frontend            →  http://localhost:${PORT}\n`);
      } else {
        console.log(`  Frontend            →  http://localhost:5173  (Vite dev server)\n`);
      }
    });
  })
  .catch(err => {
    console.error('Failed to initialize database:', err);
    process.exit(1);
  });

module.exports = app;
