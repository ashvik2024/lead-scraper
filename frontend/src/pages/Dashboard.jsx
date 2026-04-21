import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getJobs, getLeadsStats, getSheetsStatus } from '../api/index.js';
import { useAuth } from '../context/AuthContext.jsx';
import StatCard    from '../components/StatCard.jsx';
import Badge       from '../components/Badge.jsx';
import ProgressBar from '../components/ProgressBar.jsx';

function fmtDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function Dashboard() {
  const { user } = useAuth();
  const [jobs,    setJobs]    = useState([]);
  const [stats,   setStats]   = useState(null);
  const [sheets,  setSheets]  = useState(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    try {
      const [j, s, sh] = await Promise.all([getJobs(), getLeadsStats(), getSheetsStatus()]);
      setJobs(j.slice(0, 8));
      setStats(s);
      setSheets(sh);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  const activeJobs = jobs.filter(j => j.status === 'running' || j.status === 'pending').length;

  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">
            Welcome back{user?.name ? `, ${user.name.split(' ')[0]}` : ''} 👋
          </h1>
          <p className="text-sm text-gray-500 mt-1">Here's what's happening with your leads</p>
        </div>
        <Link to="/scrape" className="btn-primary">
          + New Scrape
        </Link>
      </div>

      {/* Google Sheets banner */}
      {sheets && (
        <div className={`flex items-center justify-between px-5 py-3.5 rounded-2xl border text-sm ${
          sheets.configured
            ? 'bg-green-500/5 border-green-500/20 text-green-400'
            : 'bg-amber-500/5 border-amber-500/20 text-amber-400'
        }`}>
          <div className="flex items-center gap-2.5">
            <span>📊</span>
            {sheets.configured
              ? <span>Google Sheets sync is <strong>active</strong> — leads auto-sync in real time.</span>
              : <span>Google Sheets not configured — <Link to="/settings" className="underline underline-offset-2">set it up</Link> to auto-export leads.</span>
            }
          </div>
          {sheets.configured && sheets.url && (
            <a href={sheets.url} target="_blank" rel="noopener noreferrer"
              className="btn-secondary text-xs py-1.5 shrink-0">Open Sheet ↗</a>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon="✉" label="Total Leads"  value={stats?.total ?? '…'}      color="blue" />
        <StatCard icon="≡" label="Total Jobs"   value={jobs.length}              color="purple" />
        <StatCard icon="⟳" label="Active Jobs"  value={activeJobs}              color={activeJobs > 0 ? 'amber' : 'green'} />
        <StatCard icon="★" label="Avg Score"    value={stats?.avg_score ? `${stats.avg_score}` : '—'} sub="/100" color="green" />
      </div>

      {/* Lead quality */}
      {stats && stats.total > 0 && (
        <div className="card p-6">
          <h2 className="text-sm font-semibold text-gray-300 mb-5">Lead Quality Breakdown</h2>
          <div className="grid grid-cols-3 gap-6 text-center">
            {[
              { label: 'With Name',     value: stats.with_name,     color: 'text-blue-400' },
              { label: 'With Phone',    value: stats.with_phone,    color: 'text-green-400' },
              { label: 'With WhatsApp', value: stats.with_whatsapp, color: 'text-violet-400' },
            ].map(({ label, value, color }) => (
              <div key={label}>
                <p className={`text-3xl font-black ${color}`}>
                  {stats.total > 0 ? Math.round((value / stats.total) * 100) : 0}%
                </p>
                <p className="text-xs text-gray-500 mt-1 font-medium">{label}</p>
                <p className="text-xs text-gray-600 mt-0.5">{value.toLocaleString()} leads</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent jobs */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
          <h2 className="font-semibold text-gray-200">Recent Jobs</h2>
          <Link to="/jobs" className="text-sm text-blue-400 hover:text-blue-300 transition-colors">View all →</Link>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mr-2" />
            Loading…
          </div>
        ) : jobs.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-500">
            <div className="w-14 h-14 rounded-2xl bg-gray-800 flex items-center justify-center text-2xl mb-4">🔍</div>
            <p className="font-medium text-gray-300">No scrape jobs yet</p>
            <p className="text-sm mt-1.5">
              <Link to="/scrape" className="text-blue-400 hover:text-blue-300 transition-colors">Start your first scrape →</Link>
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-800/50">
            {jobs.map(job => (
              <Link
                key={job.id}
                to={`/jobs/${job.id}`}
                className="flex items-center gap-4 px-6 py-4 hover:bg-gray-800/30 transition-colors group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <p className="font-medium text-gray-100 truncate text-sm">{job.name}</p>
                    <Badge status={job.status} />
                  </div>
                  <ProgressBar value={job.processed_urls} max={job.total_urls} showLabel={false} />
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-blue-400">{job.leads_found} leads</p>
                  <p className="text-xs text-gray-600 mt-0.5">{fmtDate(job.created_at)}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
