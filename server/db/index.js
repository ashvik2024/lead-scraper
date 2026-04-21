// DB factory — picks MongoDB (cloud) or local JSON file based on MONGODB_URI env var.
let _adapter = null;

async function initDb() {
  if (_adapter) return _adapter;

  if (process.env.MONGODB_URI) {
    const { connect } = require('./mongo');
    try {
      _adapter = await connect(process.env.MONGODB_URI);
    } catch (err) {
      // Provide actionable diagnosis instead of a raw driver stack trace
      if (err.code === 'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR' ||
          (err.message && err.message.includes('SSL alert number 80'))) {
        console.error('\n  ✗ MongoDB TLS error — most likely cause: IP not whitelisted on Atlas.');
        console.error('    Fix: MongoDB Atlas → Network Access → Add IP → Allow from Anywhere (0.0.0.0/0)');
        console.error(`    Your current IP: run "curl -4 -s https://ifconfig.me"\n`);
      }
      throw err;
    }
  } else {
    _adapter = require('./local');
    console.log('  Using local JSON store  (set MONGODB_URI for MongoDB)');
  }

  return _adapter;
}

// Proxy that lazily forwards all calls to the initialized adapter.
const db = new Proxy({}, {
  get(_, prop) {
    return (...args) => {
      if (!_adapter) throw new Error('DB not initialized. Call initDb() at startup.');
      return _adapter[prop](...args);
    };
  },
});

module.exports = { initDb, db };
