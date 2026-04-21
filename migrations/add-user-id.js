/**
 * Migration: assign all orphan jobs/leads (no user_id) to a target user.
 *
 * Usage:
 *   ASSIGN_TO_EMAIL=you@example.com node migrations/add-user-id.js
 *
 * The user identified by ASSIGN_TO_EMAIL must already have an account.
 * All jobs and leads that have no user_id are assigned to that user.
 *
 * Safe to run multiple times — only records WITHOUT a user_id are touched.
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

const { initDb, db } = require('../server/db/index');

const TARGET_EMAIL = process.env.ASSIGN_TO_EMAIL;

async function run() {
  if (!TARGET_EMAIL) {
    console.error('\n  Error: set ASSIGN_TO_EMAIL environment variable\n');
    console.error('  Example: ASSIGN_TO_EMAIL=you@example.com node migrations/add-user-id.js\n');
    process.exit(1);
  }

  console.log('\n  Connecting to database...');
  await initDb();

  const user = await db.getUserByEmail(TARGET_EMAIL);
  if (!user) {
    console.error(`\n  Error: no user found with email "${TARGET_EMAIL}"`);
    console.error('  Create an account in the app first, then re-run this migration.\n');
    process.exit(1);
  }

  console.log(`  Assigning orphan records to: ${user.name} <${user.email}>`);

  const [allJobs, allLeads] = await Promise.all([
    db.getAllJobsRaw(),
    db.getAllLeadsRaw(),
  ]);

  const orphanJobs  = allJobs.filter(j  => !j.user_id);
  const orphanLeads = allLeads.filter(l => !l.user_id);

  console.log(`  Orphan jobs:  ${orphanJobs.length}`);
  console.log(`  Orphan leads: ${orphanLeads.length}`);

  if (orphanJobs.length === 0 && orphanLeads.length === 0) {
    console.log('\n  Nothing to migrate — all records already have a user_id.\n');
    process.exit(0);
  }

  await db.bulkUpdateJobUserId(user.id);
  await db.bulkUpdateLeadUserId(user.id);

  console.log('\n  Migration complete.\n');
  process.exit(0);
}

run().catch(err => {
  console.error('\n  Migration failed:', err.message, '\n');
  process.exit(1);
});
