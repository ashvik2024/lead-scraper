import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { getLeads, getJobs, deleteLead, exportLeadsUrl, getLeadsStats } from '../api/index.js';
import ScoreBar from '../components/ScoreBar.jsx';

const PAGE_SIZE = 100;

function useDebounce(value, delay) {
  const [dv, setDv] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDv(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return dv;
}

export default function Leads() {
  const [searchParams] = useSearchParams();
  const [leads,    setLeads]    = useState([]);
  const [total,    setTotal]    = useState(0);
  const [jobs,     setJobs]     = useState([]);
  const [stats,    setStats]    = useState(null);
  const [loading,  setLoading]  = useState(true);
  const [page,     setPage]     = useState(1);
  const [search,   setSearch]   = useState(searchParams.get('search') || '');
  const [jobId,    setJobId]    = useState(searchParams.get('jobId') || '');
  const [minScore, setMinScore] = useState('');
  const [sortBy,   setSortBy]   = useState('score');

  const debouncedSearch = useDebounce(search, 350);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [data, s] = await Promise.all([
        getLeads({ jobId, search: debouncedSearch, minScore, sortBy, page, pageSize: PAGE_SIZE }),
        getLeadsStats(jobId || undefined),
      ]);
      setLeads(data.leads || []);
      setTotal(data.total || 0);
      setStats(s);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [jobId, debouncedSearch, minScore, sortBy, page]);

  useEffect(() => { setPage(1); }, [jobId, debouncedSearch, minScore, sortBy]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { getJobs().then(j => setJobs(j)).catch(() => {}); }, []);

  async function handleDelete(id) {
    if (!confirm('Delete this lead?')) return;
    await deleteLead(id);
    setLeads(prev => prev.filter(l => l.id !== id));
    setTotal(prev => prev - 1);
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);
  const sorted = leads; // sorted server-side via sortBy param

  const hasFilters = search || jobId || minScore;

  return (
    <div className="p-6 lg:p-8 max-w-7xl space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">All Leads</h1>
          <p className="text-sm text-gray-500 mt-1">{total.toLocaleString()} lead{total !== 1 ? 's' : ''} total</p>
        </div>
        <a href={exportLeadsUrl(jobId || undefined)} download className="btn-success">
          ↓ Export CSV
        </a>
      </div>

      {/* Stats */}
      {stats && stats.total > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: 'Total',        value: stats.total.toLocaleString(), color: 'text-gray-100' },
            { label: 'With Name',    value: stats.with_name,              color: 'text-blue-400' },
            { label: 'With Phone',   value: stats.with_phone,             color: 'text-green-400' },
            { label: 'With WhatsApp', value: stats.with_whatsapp,         color: 'text-violet-400' },
          ].map(({ label, value, color }) => (
            <div key={label} className="card px-4 py-3.5 text-center">
              <p className={`text-2xl font-black ${color}`}>{value}</p>
              <p className="text-xs text-gray-500 mt-0.5 font-medium">{label}</p>
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div className="card p-4">
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[160px]">
            <label className="label text-xs">Search</label>
            <input className="input text-sm" placeholder="Name, email, company…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="w-44">
            <label className="label text-xs">Filter by Job</label>
            <select className="input text-sm" value={jobId} onChange={e => setJobId(e.target.value)}>
              <option value="">All Jobs</option>
              {jobs.map(j => <option key={j.id} value={j.id}>{j.name}</option>)}
            </select>
          </div>
          <div className="w-28">
            <label className="label text-xs">Min Score</label>
            <input className="input text-sm" type="number" min={0} max={100} placeholder="0–100" value={minScore} onChange={e => setMinScore(e.target.value)} />
          </div>
          <div className="w-36">
            <label className="label text-xs">Sort By</label>
            <select className="input text-sm" value={sortBy} onChange={e => setSortBy(e.target.value)}>
              <option value="score">Score ↓</option>
              <option value="name">Name A–Z</option>
              <option value="email">Email A–Z</option>
            </select>
          </div>
          {hasFilters && (
            <button className="btn-secondary text-sm py-2.5" onClick={() => { setSearch(''); setJobId(''); setMinScore(''); }}>
              ✕ Clear
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-800/50 border-b border-gray-800">
                {['Name', 'Email', 'Phone / WhatsApp', 'Company', 'Website', 'Score', ''].map(h => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-14 text-gray-500">
                    <div className="flex items-center justify-center gap-2">
                      <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                      Loading…
                    </div>
                  </td>
                </tr>
              ) : sorted.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-16 text-gray-500">
                    <div className="flex flex-col items-center gap-3">
                      <div className="w-12 h-12 rounded-2xl bg-gray-800 flex items-center justify-center text-xl">✉</div>
                      <p className="font-semibold text-gray-300">No leads found</p>
                      {hasFilters && <p className="text-xs">Try adjusting your filters</p>}
                      {!hasFilters && (
                        <Link to="/scrape" className="text-blue-400 hover:text-blue-300 text-sm transition-colors">Start a new scrape →</Link>
                      )}
                    </div>
                  </td>
                </tr>
              ) : sorted.map(lead => (
                <tr key={lead.id} className="hover:bg-gray-800/20 transition-colors group">
                  <td className="px-4 py-3 font-medium text-gray-200">
                    {lead.name || <span className="text-gray-700">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <a href={`mailto:${lead.email}`} className="text-blue-400 hover:text-blue-300 font-mono text-xs transition-colors" onClick={e => e.stopPropagation()}>
                      {lead.email}
                    </a>
                  </td>
                  <td className="px-4 py-3 text-gray-400 font-mono text-xs">
                    {lead.whatsapp ? (
                      <span className="text-green-400">📱 {lead.whatsapp}</span>
                    ) : lead.phone ? (
                      <span>📞 {lead.phone}</span>
                    ) : (
                      <span className="text-gray-700">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-gray-400 max-w-[140px] truncate text-xs">
                    {lead.company || <span className="text-gray-700">—</span>}
                  </td>
                  <td className="px-4 py-3 max-w-[160px] truncate">
                    {lead.website ? (
                      <a href={lead.website} target="_blank" rel="noopener noreferrer"
                        className="text-gray-600 hover:text-blue-400 text-xs transition-colors" onClick={e => e.stopPropagation()}>
                        {lead.website.replace(/^https?:\/\//, '')}
                      </a>
                    ) : <span className="text-gray-700">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    <ScoreBar score={lead.score || 0} />
                  </td>
                  <td className="px-4 py-3">
                    <button
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-gray-600 hover:text-red-400 text-xs px-2 py-1 hover:bg-red-500/10 rounded-lg"
                      onClick={() => handleDelete(lead.id)}
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-800 bg-gray-900/50">
            <p className="text-sm text-gray-500">
              {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, total)} of {total.toLocaleString()}
            </p>
            <div className="flex items-center gap-2">
              <button className="btn-secondary text-xs py-1.5 px-3" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>← Prev</button>
              <span className="text-sm text-gray-500 px-2">{page} / {totalPages}</span>
              <button className="btn-secondary text-xs py-1.5 px-3" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next →</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
