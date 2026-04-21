import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getJob, stopJob, deleteJob, exportLeadsUrl, getLeads, getSheetsStatus } from '../api/index.js';
import { subscribeToJobProgress } from '../api/index.js';
import Badge       from '../components/Badge.jsx';
import ProgressBar from '../components/ProgressBar.jsx';
import ScoreBar    from '../components/ScoreBar.jsx';

function fmtDate(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function elapsed(start, end) {
  if (!start) return null;
  const ms = (end || Date.now()) - start;
  if (ms < 60000) return `${Math.round(ms / 1000)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
}

const MAX_LOG = 200;

export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [job,      setJob]      = useState(null);
  const [logs,     setLogs]     = useState([]);
  const [leads,    setLeads]    = useState([]);
  const [stats,    setStats]    = useState({ processed: 0, total: 0, leads: 0 });
  const [sheets,   setSheets]   = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [stopping, setStopping] = useState(false);
  const [tick,     setTick]     = useState(0); // for live elapsed timer

  const logRef     = useRef(null);
  const autoScroll = useRef(true);

  // Tick every second while job is active so elapsed time updates live
  useEffect(() => {
    const isActive = job?.status === 'running' || job?.status === 'pending';
    if (!isActive) return;
    const t = setInterval(() => setTick(n => n + 1), 1000);
    return () => clearInterval(t);
  }, [job?.status]);

  const addLog = useCallback((entry) => {
    setLogs(prev => {
      const next = [...prev, entry];
      return next.length > MAX_LOG ? next.slice(-MAX_LOG) : next;
    });
  }, []);

  useEffect(() => {
    if (autoScroll.current && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    let cleanup;
    async function init() {
      try {
        const [j, sh] = await Promise.all([getJob(id), getSheetsStatus()]);
        setJob(j);
        setSheets(sh);
        setStats({ processed: j.processed_urls, total: j.total_urls, leads: j.leads_found });
        setLoading(false);

        const { leads: existingLeads } = await getLeads({ jobId: id, pageSize: 50 });
        setLeads(existingLeads || []);

        if (j.status === 'running' || j.status === 'pending') {
          cleanup = subscribeToJobProgress(id, {
            onStats:    (data) => {
              setStats({ processed: data.processed, total: data.total, leads: data.leads });
              setJob(prev => prev ? { ...prev, processed_urls: data.processed, leads_found: data.leads } : prev);
            },
            onUrlStart: (data) => addLog({ type: 'start', url: data.url, ts: Date.now() }),
            onUrlDone:  (data) => addLog({ type: data.success ? 'done' : 'fail', url: data.url, leads: data.leads, error: data.error, ts: Date.now() }),
            onNewLeads: (data) => {
              setLeads(prev => {
                const merged = [...(data.leads || []), ...prev];
                const seen = new Set();
                return merged.filter(l => {
                  if (seen.has(l.email)) return false;
                  seen.add(l.email);
                  return true;
                }).slice(0, 100);
              });
            },
            onStatus:   (data) => setJob(prev => prev ? { ...prev, status: data.status } : prev),
            onComplete: (data) => {
              setJob(prev => prev ? { ...prev, status: data.status || 'completed', finished_at: Date.now() } : prev);
              addLog({ type: 'complete', ts: Date.now(), leads: data.leads });
              getLeads({ jobId: id, pageSize: 50 }).then(({ leads: l }) => setLeads(l || []));
            },
            onError: () => setJob(prev => prev ? { ...prev, status: 'failed' } : prev),
          });
        }
      } catch (err) {
        console.error(err);
        setLoading(false);
      }
    }
    init();
    return () => cleanup?.();
  }, [id, addLog]);

  async function handleStop() {
    setStopping(true);
    try {
      await stopJob(id);
      setJob(prev => prev ? { ...prev, status: 'stopped' } : prev);
    } catch (err) {
      alert(err.message);
    } finally {
      setStopping(false);
    }
  }

  async function handleDelete() {
    if (!confirm('Delete this job and all its leads?')) return;
    await deleteJob(id);
    navigate('/jobs');
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mr-2" />
        Loading job…
      </div>
    );
  }

  if (!job) {
    return (
      <div className="p-8 text-gray-400">
        Job not found. <Link to="/jobs" className="text-blue-400 hover:text-blue-300">Back to jobs</Link>
      </div>
    );
  }

  const isActive = job.status === 'running' || job.status === 'pending';
  const pct = stats.total > 0 ? Math.round((stats.processed / stats.total) * 100) : 0;

  return (
    <div className="p-6 lg:p-8 max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm text-gray-500 mb-2">
            <Link to="/jobs" className="hover:text-gray-300 transition-colors">Jobs</Link>
            <span className="text-gray-700">/</span>
            <span className="text-gray-400 truncate max-w-xs">{job.name}</span>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold text-white truncate max-w-xl">{job.name}</h1>
            <Badge status={job.status} />
          </div>
          <p className="text-xs text-gray-600 mt-1">Started {fmtDate(job.started_at)}</p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          {isActive && (
            <button className="btn-danger py-2" onClick={handleStop} disabled={stopping}>
              {stopping ? 'Stopping…' : '■ Stop'}
            </button>
          )}
          <a href={exportLeadsUrl(id)} download className="btn-success py-2">↓ CSV</a>
          {sheets?.configured && sheets.url && (
            <a href={sheets.url} target="_blank" rel="noopener noreferrer" className="btn-secondary py-2">📊 Sheet ↗</a>
          )}
          <button className="btn-secondary py-2 !text-red-400 hover:!text-white hover:!bg-red-600" onClick={handleDelete}>
            Delete
          </button>
        </div>
      </div>

      {/* Progress card */}
      <div className="card p-6">
        <div className="flex items-center justify-between mb-5">
          <h2 className="font-semibold text-gray-200">Progress</h2>
          {isActive && job.started_at && (
            <span className="text-xs text-gray-500 bg-gray-800 px-3 py-1 rounded-full">
              Running for {elapsed(job.started_at)}
            </span>
          )}
          {job.finished_at && (
            <span className="text-xs text-gray-500 bg-gray-800 px-3 py-1 rounded-full">
              Finished in {elapsed(job.started_at, job.finished_at)}
            </span>
          )}
        </div>

        <ProgressBar value={stats.processed} max={stats.total} />

        <div className="grid grid-cols-4 gap-4 mt-6 text-center">
          {[
            { label: 'Total URLs',  value: stats.total,     color: 'text-gray-300' },
            { label: 'Processed',   value: stats.processed, color: 'text-blue-400' },
            { label: 'Leads Found', value: stats.leads,     color: 'text-green-400' },
            { label: 'Complete',    value: `${pct}%`,       color: 'text-violet-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="p-3 rounded-xl bg-gray-800/50">
              <p className={`text-2xl font-black ${color}`}>{value}</p>
              <p className="text-xs text-gray-500 mt-0.5">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Live log + leads */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Live log */}
        <div className="card p-5 flex flex-col">
          <h2 className="font-semibold text-gray-200 text-sm mb-3">Live Activity</h2>
          <div
            ref={logRef}
            className="log-feed flex-1 h-80 overflow-y-auto space-y-1 font-mono text-xs bg-gray-950 rounded-xl p-3 border border-gray-800"
            onScroll={e => {
              const el = e.target;
              autoScroll.current = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
            }}
          >
            {logs.length === 0 && <span className="text-gray-600">Waiting for activity…</span>}
            {logs.map((log, i) => (
              <div key={i} className={`flex items-start gap-1.5 ${
                log.type === 'fail'                    ? 'text-red-400' :
                log.type === 'done' && log.leads > 0  ? 'text-green-400' :
                log.type === 'complete'                ? 'text-blue-400' :
                'text-gray-500'
              }`}>
                <span className="shrink-0 w-3 text-center">
                  {log.type === 'start'                    ? '›' :
                   log.type === 'done' && log.leads > 0    ? '✓' :
                   log.type === 'done'                     ? '·' :
                   log.type === 'fail'                     ? '✗' :
                   log.type === 'complete'                 ? '★' : '·'}
                </span>
                <span className="truncate flex-1" title={log.url}>
                  {log.type === 'complete' ? `Done! ${log.leads || 0} total leads found.` : log.url}
                </span>
                {log.type === 'done' && log.leads > 0 && (
                  <span className="shrink-0 text-green-500 font-bold">+{log.leads}</span>
                )}
                {log.type === 'fail' && log.error && (
                  <span className="shrink-0 text-red-500 truncate max-w-[80px]" title={log.error}>{log.error}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Recent leads */}
        <div className="card p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-gray-200 text-sm">
              Leads Found {leads.length > 0 && <span className="text-gray-500 font-normal ml-1">({leads.length})</span>}
            </h2>
            {leads.length > 0 && (
              <Link to={`/leads?jobId=${id}`} className="text-xs text-blue-400 hover:text-blue-300 transition-colors">View all →</Link>
            )}
          </div>
          <div className="flex-1 h-80 overflow-y-auto dark-scroll divide-y divide-gray-800/50">
            {leads.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-gray-500 text-sm">
                <span className="text-3xl mb-3">✉</span>
                {isActive ? 'Extracting contacts…' : 'No leads found'}
              </div>
            ) : (
              leads.map((lead, i) => (
                <div key={lead.id || lead.email || i} className="py-3 px-1 hover:bg-gray-800/20 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {lead.name && <p className="text-xs font-semibold text-gray-200 truncate">{lead.name}</p>}
                      <p className="text-xs text-blue-400 truncate font-mono">{lead.email}</p>
                      {lead.company && <p className="text-xs text-gray-500 truncate mt-0.5">{lead.company}</p>}
                    </div>
                    <ScoreBar score={lead.score || 0} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
