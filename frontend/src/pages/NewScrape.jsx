import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createJob } from '../api/index.js';

function parseUrls(raw) {
  return raw.split(/[\n,]+/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
}

export default function NewScrape() {
  const navigate = useNavigate();
  const [name,       setName]       = useState('');
  const [urlsText,   setUrlsText]   = useState('');
  const [concurrency, setConcurrency] = useState(5);
  const [loading,    setLoading]    = useState(false);
  const [error,      setError]      = useState('');

  const urlCount = parseUrls(urlsText).length;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    const urls = parseUrls(urlsText);
    if (urls.length === 0) { setError('Please enter at least one URL.'); return; }
    setLoading(true);
    try {
      const job = await createJob(name, urls, concurrency);
      navigate(`/jobs/${job.id}`);
    } catch (err) {
      setError(err.message || 'Failed to start job.');
      setLoading(false);
    }
  }

  return (
    <div className="p-6 lg:p-8 max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">New Scrape Job</h1>
        <p className="text-sm text-gray-500 mt-1">Enter website URLs and we'll extract contact information from each one.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Job name */}
        <div className="card p-6 space-y-3">
          <div>
            <label className="label">
              Job Name <span className="text-gray-600 font-normal">(optional)</span>
            </label>
            <input
              className="input"
              placeholder="e.g. Shopify store leads — April 2026"
              value={name}
              onChange={e => setName(e.target.value)}
              disabled={loading}
            />
          </div>
        </div>

        {/* URLs */}
        <div className="card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <label className="label mb-0">Website URLs</label>
            {urlCount > 0 && (
              <span className="text-xs font-semibold text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2.5 py-1 rounded-full">
                {urlCount} URL{urlCount !== 1 ? 's' : ''} detected
              </span>
            )}
          </div>
          <p className="text-xs text-gray-500">
            One URL per line or comma-separated. Plain domains like <code className="bg-gray-800 px-1 rounded text-gray-300">example.com</code> work fine.
          </p>
          <textarea
            className="input font-mono text-xs h-64 resize-y"
            placeholder={`https://example.com\nhttps://myshop.myshopify.com\nfreelancer-portfolio.com`}
            value={urlsText}
            onChange={e => setUrlsText(e.target.value)}
            disabled={loading}
            spellCheck={false}
            required
          />
        </div>

        {/* Settings */}
        <div className="card p-6">
          <h2 className="text-sm font-semibold text-gray-300 mb-5">Crawler Settings</h2>
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="label mb-0">Concurrency</label>
                <span className="text-sm font-bold text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2.5 py-0.5 rounded-lg">
                  {concurrency}
                </span>
              </div>
              <input
                type="range"
                min={1} max={10}
                value={concurrency}
                onChange={e => setConcurrency(Number(e.target.value))}
                disabled={loading}
                className="w-full accent-blue-500 cursor-pointer"
              />
              <div className="flex justify-between text-xs text-gray-600 mt-1">
                <span>1 (slow)</span>
                <span>5 (balanced)</span>
                <span>10 (fast)</span>
              </div>
              <p className="text-xs text-gray-500 mt-2">Parallel sites processed simultaneously. Higher = faster but more resource-intensive.</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2.5 bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-3 rounded-xl">
            <span className="shrink-0">⚠</span>
            {error}
          </div>
        )}

        <div className="flex gap-3">
          <button
            type="submit"
            className="btn-primary px-6"
            disabled={loading || urlCount === 0}
          >
            {loading ? (
              <>
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Starting…
              </>
            ) : (
              <>⟳ Start Scraping ({urlCount || 0} URLs)</>
            )}
          </button>
          <button type="button" className="btn-secondary" onClick={() => navigate(-1)} disabled={loading}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
