// MongoDB adapter — used in production when MONGODB_URI is set.
const { MongoClient, ObjectId } = require('mongodb');

let client = null;
let _db    = null;

async function connect(uri) {
  client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 15000,
    connectTimeoutMS:         15000,
    tls:                      true,
  });
  await client.connect();
  _db = client.db('contact_finder');

  // Indexes
  const users = _db.collection('users');
  const jobs  = _db.collection('jobs');
  const leads = _db.collection('leads');

  await users.createIndex({ email: 1 },     { unique: true });
  await users.createIndex({ google_id: 1 }, { sparse: true });
  await jobs.createIndex ({ created_at: -1 });
  await jobs.createIndex ({ user_id: 1 });
  await leads.createIndex({ job_id: 1 });
  await leads.createIndex({ user_id: 1 });
  await leads.createIndex({ score: -1 });
  await leads.createIndex({ email: 1 });

  console.log('✓ MongoDB connected');

  process.on('SIGTERM', () => client.close());
  process.on('SIGINT',  () => { client.close(); process.exit(0); });

  return adapter;
}

const adapter = {
  // ── Users ─────────────────────────────────────────────────────────────
  async createUser(user) {
    await _db.collection('users').insertOne({ ...user });
    return user;
  },
  async getUserByEmail(email) {
    return _db.collection('users').findOne(
      { email: email.toLowerCase() },
      { collation: { locale: 'en', strength: 2 } }
    );
  },
  async getUserById(id) {
    return _db.collection('users').findOne({ id });
  },
  async getUserByGoogleId(googleId) {
    return _db.collection('users').findOne({ google_id: googleId });
  },
  async getUserByResetToken(token) {
    return _db.collection('users').findOne({ reset_token: token });
  },
  async updateUser(id, updates) {
    await _db.collection('users').updateOne({ id }, { $set: updates });
    return _db.collection('users').findOne({ id });
  },

  // ── Jobs ─────────────────────────────────────────────────────────────
  async getJobs(userId) {
    const query = userId ? { user_id: userId } : {};
    return _db.collection('jobs').find(query).sort({ created_at: -1 }).toArray();
  },
  async getJob(id) {
    return _db.collection('jobs').findOne({ id }) || null;
  },
  async insertJob(job) {
    await _db.collection('jobs').insertOne({ ...job });
    return job;
  },
  async updateJob(id, updates) {
    await _db.collection('jobs').updateOne({ id }, { $set: updates });
  },
  async incrementJob(id, fields) {
    await _db.collection('jobs').updateOne({ id }, { $inc: fields });
  },
  async deleteJob(id) {
    await _db.collection('jobs').deleteOne({ id });
    await _db.collection('leads').deleteMany({ job_id: id });
  },

  // ── Leads ─────────────────────────────────────────────────────────────
  async insertLeads(leads) {
    if (leads.length === 0) return;
    await _db.collection('leads').insertMany(
      leads.map(l => ({ ...l, _id: new ObjectId() }))
    );
  },
  async getLeads(filters = {}) {
    const query = {};
    if (filters.userId)  query.user_id = filters.userId;
    if (filters.jobId)   query.job_id  = filters.jobId;
    if (filters.search) {
      const re = { $regex: filters.search, $options: 'i' };
      query.$or = [{ name: re }, { email: re }, { company: re }, { website: re }];
    }
    if (filters.minScore !== undefined && filters.minScore !== '') {
      query.score = { $gte: Number(filters.minScore) };
    }
    let sortSpec;
    if (filters.sortBy === 'name')  sortSpec = { name: 1, score: -1 };
    else if (filters.sortBy === 'email') sortSpec = { email: 1 };
    else sortSpec = { score: -1 };
    return _db.collection('leads').find(query).sort(sortSpec).toArray();
  },
  async deleteLead(id, userId) {
    const q = ObjectId.isValid(id)
      ? { _id: new ObjectId(id) }
      : { id: Number(id) };
    if (userId) q.user_id = userId; // only delete if it belongs to this user
    await _db.collection('leads').deleteOne(q);
  },
  async deleteLeadsByJob(jobId) {
    await _db.collection('leads').deleteMany({ job_id: jobId });
  },
  async getStats(jobId, userId) {
    const match = {};
    if (userId) match.user_id = userId;
    if (jobId)  match.job_id  = jobId;
    const result = await _db.collection('leads').aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          total:         { $sum: 1 },
          avg_score:     { $avg: '$score' },
          max_score:     { $max: '$score' },
          with_phone:    { $sum: { $cond: [{ $gt: ['$phone',    ''] }, 1, 0] } },
          with_whatsapp: { $sum: { $cond: [{ $gt: ['$whatsapp', ''] }, 1, 0] } },
          with_name:     { $sum: { $cond: [{ $gt: ['$name',     ''] }, 1, 0] } },
        },
      },
    ]).toArray();
    if (!result.length) return { total: 0, avg_score: 0, max_score: 0, with_phone: 0, with_whatsapp: 0, with_name: 0 };
    const r = result[0];
    return {
      total:         r.total,
      avg_score:     Math.round((r.avg_score || 0) * 10) / 10,
      max_score:     r.max_score || 0,
      with_phone:    r.with_phone,
      with_whatsapp: r.with_whatsapp,
      with_name:     r.with_name,
    };
  },

  // ── Migration helpers ─────────────────────────────────────────────────
  async getAllJobsRaw()  { return _db.collection('jobs').find({}).toArray(); },
  async getAllLeadsRaw() { return _db.collection('leads').find({}).toArray(); },
  async bulkUpdateJobUserId(userId) {
    await _db.collection('jobs').updateMany({ user_id: { $exists: false } }, { $set: { user_id: userId } });
  },
  async bulkUpdateLeadUserId(userId) {
    await _db.collection('leads').updateMany({ user_id: { $exists: false } }, { $set: { user_id: userId } });
  },
};

module.exports = { connect, adapter };
