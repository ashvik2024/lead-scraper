// Shim — actual DB implementation moved to server/db/index.js
// Kept so any legacy require('./db') still resolves.
const { db } = require('./db/index');
module.exports = db;
