// Local JSON file store — async API, no native dependencies.
// Used when MONGODB_URI is not set (local development).
const fs = require('fs');
const path = require('path');

const DATA_DIR  = path.join(__dirname, '..', '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

const state = { users: [], jobs: [], leads: [], _seq: 1 };

function load() {
  try {
    const raw  = fs.readFileSync(DATA_FILE, 'utf8');
    const data = JSON.parse(raw);
    state.users  = data.users  || [];
    state.jobs   = data.jobs   || [];
    state.leads  = data.leads  || [];
    state._seq   = state.leads.reduce((m, l) => Math.max(m, l.id || 0), 0) + 1;

    // Auto-recover stale running/pending jobs from a crashed session
    let recovered = 0;
    state.jobs = state.jobs.map(j => {
      if (j.status === 'running' || j.status === 'pending') {
        recovered++;
        return { ...j, status: 'stopped', finished_at: Date.now() };
      }
      return j;
    });
    if (recovered > 0) {
      console.log(`  Auto-recovered ${recovered} stale job(s) from previous session`);
      scheduleSave();
    }
  } catch { /* fresh start */ }
}

let _saveTimer = null;
function scheduleSave() {
  if (_saveTimer) return;
  _saveTimer = setTimeout(() => {
    _saveTimer = null;
    try { fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8'); }
    catch (e) { console.error('DB save error:', e.message); }
  }, 150);
}

function flush() {
  if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
  try { fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8'); }
  catch (e) { console.error('DB flush error:', e.message); }
}

load();
process.on('exit', flush);
process.on('SIGTERM', () => { flush(); process.exit(0); });
process.on('SIGINT',  () => { flush(); process.exit(0); });

// ── API ───────────────────────────────────────────────────────────────────────

const adapter = {
  // ── Users ─────────────────────────────────────────────────────────────
  async createUser(user) {
    state.users.push({ ...user });
    scheduleSave();
    return user;
  },
  async getUserByEmail(email) {
    return state.users.find(u => u.email.toLowerCase() === email.toLowerCase()) || null;
  },
  async getUserById(id) {
    return state.users.find(u => u.id === id) || null;
  },
  async getUserByGoogleId(googleId) {
    return state.users.find(u => u.google_id === googleId) || null;
  },
  async getUserByResetToken(token) {
    return state.users.find(u => u.reset_token === token) || null;
  },
  async updateUser(id, updates) {
    const i = state.users.findIndex(u => u.id === id);
    if (i >= 0) { state.users[i] = { ...state.users[i], ...updates }; scheduleSave(); }
    return state.users.find(u => u.id === id) || null;
  },

  // ── Jobs ─────────────────────────────────────────────────────────────
  async getJobs(userId) {
    let jobs = [...state.jobs];
    if (userId) jobs = jobs.filter(j => j.user_id === userId);
    return jobs.sort((a, b) => (b.created_at || 0) - (a.created_at || 0));
  },
  async getJob(id) {
    return state.jobs.find(j => j.id === id) || null;
  },
  async insertJob(job) {
    state.jobs.push({ ...job });
    scheduleSave();
    return job;
  },
  async updateJob(id, updates) {
    const i = state.jobs.findIndex(j => j.id === id);
    if (i >= 0) { state.jobs[i] = { ...state.jobs[i], ...updates }; scheduleSave(); }
  },
  async incrementJob(id, fields) {
    const i = state.jobs.findIndex(j => j.id === id);
    if (i >= 0) {
      for (const [k, v] of Object.entries(fields)) {
        state.jobs[i][k] = (state.jobs[i][k] || 0) + v;
      }
      scheduleSave();
    }
  },
  async deleteJob(id) {
    state.jobs  = state.jobs.filter(j => j.id !== id);
    state.leads = state.leads.filter(l => l.job_id !== id);
    scheduleSave();
  },

  // ── Leads ─────────────────────────────────────────────────────────────
  async insertLeads(leads) {
    for (const lead of leads) state.leads.push({ ...lead, id: state._seq++ });
    scheduleSave();
  },
  async getLeads(filters = {}) {
    let leads = [...state.leads];
    if (filters.userId)  leads = leads.filter(l => l.user_id === filters.userId);
    if (filters.jobId)   leads = leads.filter(l => l.job_id === filters.jobId);
    if (filters.search) {
      const s = filters.search.toLowerCase();
      leads = leads.filter(l =>
        (l.name    || '').toLowerCase().includes(s) ||
        (l.email   || '').toLowerCase().includes(s) ||
        (l.company || '').toLowerCase().includes(s) ||
        (l.website || '').toLowerCase().includes(s)
      );
    }
    if (filters.minScore !== undefined && filters.minScore !== '') {
      leads = leads.filter(l => (l.score || 0) >= Number(filters.minScore));
    }
    if (filters.sortBy === 'name') {
      leads.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } else if (filters.sortBy === 'email') {
      leads.sort((a, b) => (a.email || '').localeCompare(b.email || ''));
    } else {
      leads.sort((a, b) => (b.score || 0) - (a.score || 0));
    }
    return leads;
  },
  async deleteLead(id, userId) {
    state.leads = state.leads.filter(l => {
      if (l.id !== Number(id)) return true;
      if (userId && l.user_id && l.user_id !== userId) return true; // ownership mismatch — keep
      return false;
    });
    scheduleSave();
  },
  async deleteLeadsByJob(jobId) {
    state.leads = state.leads.filter(l => l.job_id !== jobId);
    scheduleSave();
  },
  async getStats(jobId, userId) {
    let leads = [...state.leads];
    if (userId) leads = leads.filter(l => l.user_id === userId);
    if (jobId)  leads = leads.filter(l => l.job_id  === jobId);
    const n = leads.length;
    return {
      total:         n,
      avg_score:     n ? Math.round((leads.reduce((s, l) => s + (l.score || 0), 0) / n) * 10) / 10 : 0,
      max_score:     n ? Math.max(...leads.map(l => l.score || 0)) : 0,
      with_phone:    leads.filter(l => l.phone).length,
      with_whatsapp: leads.filter(l => l.whatsapp).length,
      with_name:     leads.filter(l => l.name).length,
    };
  },

  // ── Migration helpers ─────────────────────────────────────────────────
  async getAllJobsRaw()   { return [...state.jobs]; },
  async getAllLeadsRaw()  { return [...state.leads]; },
  async bulkUpdateJobUserId(userId)  {
    state.jobs  = state.jobs.map(j => j.user_id ? j : { ...j, user_id: userId });
    scheduleSave();
  },
  async bulkUpdateLeadUserId(userId) {
    state.leads = state.leads.map(l => l.user_id ? l : { ...l, user_id: userId });
    scheduleSave();
  },
};

module.exports = adapter;
