import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getJobs, deleteJob } from '../api/index.js';
import Badge      from '../components/Badge.jsx';
import ProgressBar from '../components/ProgressBar.jsx';

function fmtDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function Jobs() {
  const [jobs,    setJobs]    = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const j = await getJobs();
      setJobs(j);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  async function handleDelete(e, id) {
    e.preventDefault();
    if (!confirm('Delete this job and all its leads?')) return;
    await deleteJob(id);
    setJobs(prev => prev.filter(j => j.id !== id));
  }

  return (
    <div className="p-6 lg:p-8 max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">All Jobs</h1>
          <p className="text-sm text-gray-500 mt-1">{jobs.length} job{jobs.length !== 1 ? 's' : ''} total</p>
        </div>
        <Link to="/scrape" className="btn-primary">+ New Scrape</Link>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-24 text-gray-500">
          <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mr-2" />
          Loading…
        </div>
      ) : jobs.length === 0 ? (
        <div className="card flex flex-col items-center justify-center py-24 text-gray-500">
          <div className="w-16 h-16 rounded-3xl bg-gray-800 flex items-center justify-center text-3xl mb-5">🔍</div>
          <p className="font-semibold text-gray-300 text-lg">No jobs yet</p>
          <p className="text-sm mt-2">
            <Link to="/scrape" className="text-blue-400 hover:text-blue-300 transition-colors">Create your first scrape job →</Link>
          </p>
        </div>
      ) : (
        <div className="card overflow-hidden divide-y divide-gray-800/50">
          {jobs.map(job => (
            <Link
              key={job.id}
              to={`/jobs/${job.id}`}
              className="flex items-center gap-6 px-6 py-5 hover:bg-gray-800/30 transition-colors group"
            >
              {/* Status indicator */}
              <div className={`w-2 h-2 rounded-full shrink-0 ${
                job.status === 'running' ? 'bg-blue-400 animate-pulse' :
                job.status === 'completed' ? 'bg-green-400' :
                job.status === 'failed' ? 'bg-red-400' :
                'bg-gray-600'
              }`} />

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2.5 mb-2">
                  <p className="font-semibold text-gray-100 truncate text-sm">{job.name}</p>
                  <Badge status={job.status} />
                </div>
                <div className="max-w-xs">
                  <ProgressBar value={job.processed_urls} max={job.total_urls || 1} showLabel={false} />
                </div>
                <p className="text-xs text-gray-600 mt-1.5">
                  {job.processed_urls}/{job.total_urls} URLs · {fmtDate(job.created_at)}
                </p>
              </div>

              {/* Leads count */}
              <div className="text-center shrink-0">
                <p className="text-2xl font-black text-blue-400">{job.leads_found}</p>
                <p className="text-xs text-gray-500">leads</p>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  className="btn-secondary text-xs py-1.5 px-3"
                  onClick={e => { e.preventDefault(); window.location.href = `/api/leads/export?jobId=${job.id}`; }}
                >
                  ↓ CSV
                </button>
                <button
                  className="btn-danger text-xs py-1.5 px-3"
                  onClick={e => handleDelete(e, job.id)}
                >
                  Delete
                </button>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
