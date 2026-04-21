const BASE = '/api';

async function req(method, path, body, { noRedirect = false } = {}) {
  const opts = {
    method,
    headers:     { 'Content-Type': 'application/json' },
    credentials: 'include',
  };
  if (body !== undefined) opts.body = JSON.stringify(body);

  const res = await fetch(BASE + path, opts);

  if (res.status === 401) {
    // Only redirect to login for session-expired calls, not for startup auth checks
    if (!noRedirect &&
        !window.location.pathname.startsWith('/login') &&
        !window.location.pathname.startsWith('/register') &&
        !window.location.pathname.startsWith('/forgot-password') &&
        !window.location.pathname.startsWith('/reset-password') &&
        window.location.pathname !== '/') {
      window.location.href = '/login';
    }
    const err = await res.json().catch(() => ({ error: 'Not authenticated' }));
    throw new Error(err.error || 'Not authenticated');
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export const registerUser    = (name, email, password, rememberMe = false) =>
  req('POST', '/auth/register', { name, email, password, rememberMe });

export const loginUser       = (email, password, rememberMe = false) =>
  req('POST', '/auth/login', { email, password, rememberMe });

export const logoutUser      = () => req('POST', '/auth/logout');
export const getCurrentUser  = () => req('GET',  '/auth/me', undefined, { noRedirect: true });
export const forgotPassword  = (email) => req('POST', '/auth/forgot-password', { email });
export const resetPassword   = (token, password) => req('POST', '/auth/reset-password', { token, password });
export const updateProfile   = (name) => req('PATCH', '/auth/profile', { name });

// ── Jobs ──────────────────────────────────────────────────────────────────────

export const getJobs   = ()     => req('GET',    '/jobs');
export const getJob    = (id)   => req('GET',    `/jobs/${id}`);
export const createJob = (name, urls, concurrency) =>
  req('POST', '/jobs', { name, urls, concurrency });
export const stopJob   = (id)   => req('POST',   `/jobs/${id}/stop`);
export const deleteJob = (id)   => req('DELETE',  `/jobs/${id}`);

// ── Leads ─────────────────────────────────────────────────────────────────────

export const getLeads = (params = {}) => {
  const qs = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  ).toString();
  return req('GET', `/leads${qs ? '?' + qs : ''}`);
};
export const getLeadsStats = (jobId) =>
  req('GET', `/leads/stats${jobId ? '?jobId=' + jobId : ''}`);
export const deleteLead    = (id) => req('DELETE', `/leads/${id}`);

export const exportLeadsUrl = (jobId) =>
  BASE + `/leads/export${jobId ? '?jobId=' + jobId : ''}`;

// ── Sheets ────────────────────────────────────────────────────────────────────

export const getSheetsStatus      = () => req('GET',  '/sheets/status');
export const testSheetsConnection = () => req('POST', '/sheets/test');

// ── SSE — returns a cleanup function ─────────────────────────────────────────

export function subscribeToJobProgress(jobId, handlers = {}) {
  const es = new EventSource(`${BASE}/jobs/${jobId}/progress`, { withCredentials: true });

  es.onmessage = (e) => {
    let data;
    try { data = JSON.parse(e.data); } catch { return; }

    handlers.onEvent?.(data);

    if      (data.type === 'url_start')  handlers.onUrlStart?.(data);
    else if (data.type === 'url_done')   handlers.onUrlDone?.(data);
    else if (data.type === 'stats')      handlers.onStats?.(data);
    else if (data.type === 'new_leads')  handlers.onNewLeads?.(data);
    else if (data.type === 'status')     handlers.onStatus?.(data);
    else if (data.type === 'complete') {
      handlers.onComplete?.(data);
      es.close();
    }
  };

  es.onerror = (e) => {
    handlers.onError?.(e);
    es.close();
  };

  return () => es.close();
}
