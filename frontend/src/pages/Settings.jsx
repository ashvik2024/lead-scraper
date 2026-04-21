import React, { useEffect, useState } from 'react';
import { getSheetsStatus, testSheetsConnection } from '../api/index.js';

function CopyBox({ value }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 mt-1.5">
      <code className="flex-1 block bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-xs font-mono break-all text-gray-300">
        {value}
      </code>
      <button
        className="btn-secondary text-xs py-1.5 px-3 shrink-0"
        onClick={() => { navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
      >
        {copied ? '✓ Copied' : 'Copy'}
      </button>
    </div>
  );
}

function Step({ n, title, children }) {
  return (
    <div className="flex gap-4">
      <div className="shrink-0 w-7 h-7 rounded-full bg-blue-600/20 border border-blue-500/30 text-blue-400 text-xs font-bold flex items-center justify-center mt-0.5">
        {n}
      </div>
      <div className="flex-1 pb-6 border-b border-gray-800 last:border-0">
        <p className="font-medium text-gray-200 mb-1.5">{title}</p>
        {children}
      </div>
    </div>
  );
}

export default function Settings() {
  const [status,     setStatus]     = useState(null);
  const [testing,    setTesting]    = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [loadError,  setLoadError]  = useState(false);

  useEffect(() => {
    getSheetsStatus()
      .then(setStatus)
      .catch(() => setLoadError(true));
  }, []);

  async function handleTest() {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testSheetsConnection();
      setTestResult(res);
    } catch (e) {
      setTestResult({ ok: false, error: e.message });
    } finally {
      setTesting(false);
    }
  }

  const configured = status?.configured;

  return (
    <div className="p-6 lg:p-8 max-w-3xl space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Settings & Integrations</h1>
        <p className="text-sm text-gray-500 mt-1">Connect external services to sync your leads automatically.</p>
      </div>

      {loadError && (
        <div className="flex items-center gap-2.5 bg-red-500/10 border border-red-500/20 text-red-400 text-sm px-4 py-3 rounded-xl">
          <span className="shrink-0">⚠</span>
          Failed to load settings. Make sure you are signed in.
        </div>
      )}

      {/* Google Sheets Integration Card */}
      <div className="card overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-xl">
              📊
            </div>
            <div>
              <h2 className="font-semibold text-white">Google Sheets</h2>
              <p className="text-xs text-gray-500">Auto-sync leads to a spreadsheet in real time</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {configured && status?.url && (
              <a
                href={status.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary text-xs py-1.5"
              >
                Open Sheet ↗
              </a>
            )}
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
              configured
                ? 'bg-green-500/10 border-green-500/20 text-green-400'
                : 'bg-gray-800 border-gray-700 text-gray-500'
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${configured ? 'bg-green-400' : 'bg-gray-500'}`} />
              {status === null && !loadError ? 'Loading…' : configured ? 'Configured' : 'Not configured'}
            </span>
          </div>
        </div>

        {/* Test button + result */}
        {configured && (
          <div className="px-6 py-4 bg-green-500/5 border-b border-green-500/10 flex items-center justify-between gap-4">
            <div className="text-sm text-green-400">
              {testResult?.ok
                ? `✓ Connected to "${testResult.sheetTitle}" — ${testResult.email}`
                : testResult?.error
                ? `✗ ${testResult.error}`
                : `Sheet ID: ${status.sheetId}`}
            </div>
            <button
              className="btn-secondary text-xs py-1.5"
              onClick={handleTest}
              disabled={testing}
            >
              {testing
                ? <><span className="animate-spin inline-block w-3 h-3 border-2 border-gray-500 border-t-transparent rounded-full" /> Testing…</>
                : '⟳ Test Connection'}
            </button>
          </div>
        )}

        {/* Setup guide */}
        <div className="px-6 py-6">
          <h3 className="text-sm font-semibold text-gray-300 mb-5">
            {configured ? 'How it works' : 'Setup instructions'}
          </h3>

          <div className="space-y-0">
            <Step n="1" title="Create a Google Cloud project">
              <p className="text-sm text-gray-400">
                Go to{' '}
                <a href="https://console.cloud.google.com" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 transition-colors underline underline-offset-2">
                  console.cloud.google.com
                </a>
                , create a new project, then enable the <strong className="text-gray-300">Google Sheets API</strong> under APIs &amp; Services → Library.
              </p>
            </Step>

            <Step n="2" title="Create a Service Account">
              <p className="text-sm text-gray-400">
                Go to IAM &amp; Admin → Service Accounts → Create Service Account. Give it any name. Then go to its{' '}
                <strong className="text-gray-300">Keys</strong> tab → Add Key → JSON. Download the key file.
              </p>
            </Step>

            <Step n="3" title="Create a Google Sheet & share it">
              <p className="text-sm text-gray-400 mb-2">
                Create a new spreadsheet at{' '}
                <a href="https://sheets.google.com" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 transition-colors underline underline-offset-2">
                  sheets.google.com
                </a>
                . Click <strong className="text-gray-300">Share</strong> and add your service account email (looks like{' '}
                <code className="text-xs bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">
                  xxx@project.iam.gserviceaccount.com
                </code>
                ) with <strong className="text-gray-300">Editor</strong> access.
              </p>
              <p className="text-sm text-gray-400">Copy the sheet ID from the URL:</p>
              <CopyBox value="https://docs.google.com/spreadsheets/d/ ← SHEET_ID_HERE ← /edit" />
            </Step>

            <Step n="4" title="Set environment variables">
              <p className="text-sm text-gray-400 mb-3">
                Add these to your{' '}
                <code className="text-xs bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">.env</code>
                {' '}file (local) or Render dashboard (cloud):
              </p>

              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-gray-400 mb-1">GOOGLE_SHEETS_ID</p>
                  <CopyBox value="your-sheet-id-from-url" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-400 mb-1">GOOGLE_SERVICE_ACCOUNT_JSON</p>
                  <p className="text-xs text-gray-500 mb-1">Paste the entire contents of the downloaded JSON key file (as one line — remove all newlines):</p>
                  <CopyBox value={'{"type":"service_account","project_id":"...","private_key":"-----BEGIN RSA PRIVATE KEY-----\\n...","client_email":"name@project.iam.gserviceaccount.com",...}'} />
                </div>
              </div>
            </Step>

            <Step n="5" title="Restart the server">
              <p className="text-sm text-gray-400">
                After setting env vars, restart the API server. From now on, every lead found during a scrape will be{' '}
                <strong className="text-gray-300">automatically appended to your sheet in real time</strong>.
              </p>
              {configured && (
                <div className="mt-3 p-3 bg-green-500/10 rounded-xl border border-green-500/20 text-sm text-green-400">
                  ✓ Google Sheets is active. Leads are syncing automatically.
                </div>
              )}
            </Step>
          </div>
        </div>
      </div>

      {/* MongoDB card */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-500/10 border border-green-500/20 flex items-center justify-center text-xl">🍃</div>
            <div>
              <h2 className="font-semibold text-white">MongoDB Atlas</h2>
              <p className="text-xs text-gray-500">Cloud database for persistent storage across deploys</p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-gray-800 border border-gray-700 text-gray-400">
            <span className="w-1.5 h-1.5 rounded-full bg-gray-500" />
            See .env for config
          </span>
        </div>
        <div className="px-6 py-5">
          <p className="text-sm text-gray-400 mb-4">
            Without MongoDB, data is stored in a local JSON file (
            <code className="text-xs bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">data/store.json</code>
            ) which is lost on Render redeploys. Set{' '}
            <code className="text-xs bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">MONGODB_URI</code>
            {' '}for persistent cloud storage.
          </p>
          <a
            href="https://cloud.mongodb.com"
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary text-sm"
          >
            Get free MongoDB Atlas account ↗
          </a>
        </div>
      </div>

      {/* Render.com deploy card */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-gray-800">
          <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-xl">☁</div>
          <div>
            <h2 className="font-semibold text-white">Deploy to Cloud (Render.com)</h2>
            <p className="text-xs text-gray-500">Host this app for free — no VS Code needed</p>
          </div>
        </div>
        <div className="px-6 py-5 space-y-2.5 text-sm text-gray-400">
          <p><strong className="text-gray-300">1.</strong> Push this project to a GitHub repository.</p>
          <p><strong className="text-gray-300">2.</strong> Go to <a href="https://render.com" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300 transition-colors">render.com</a> → New Web Service → connect your repo.</p>
          <p><strong className="text-gray-300">3.</strong> Render auto-detects <code className="text-xs bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">render.yaml</code> and configures everything.</p>
          <p><strong className="text-gray-300">4.</strong> Add env vars in the Render dashboard: <code className="text-xs bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">MONGODB_URI</code>, <code className="text-xs bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">GOOGLE_SHEETS_ID</code>, <code className="text-xs bg-gray-800 border border-gray-700 px-1.5 py-0.5 rounded text-gray-300">GOOGLE_SERVICE_ACCOUNT_JSON</code>.</p>
          <p><strong className="text-gray-300">5.</strong> Deploy. Your app gets a public URL — share it with anyone.</p>
          <div className="mt-4">
            <a
              href="https://render.com/deploy"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary inline-flex"
            >
              Deploy on Render ↗
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
