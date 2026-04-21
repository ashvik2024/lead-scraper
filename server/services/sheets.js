/**
 * Google Sheets sync service.
 *
 * Activated when ALL three env vars are set:
 *   GOOGLE_SHEETS_ID            — spreadsheet ID from the URL
 *   GOOGLE_SERVICE_ACCOUNT_JSON — full JSON key file content (stringified)
 *
 * Setup steps (one-time):
 *  1. Create a Google Cloud project → https://console.cloud.google.com
 *  2. Enable Google Sheets API
 *  3. Create a Service Account → IAM & Admin → Service Accounts
 *  4. Generate a JSON key → download it
 *  5. Create a Google Sheet, share it with the service account's email (Editor)
 *  6. Copy the sheet ID from the URL: docs.google.com/spreadsheets/d/<ID>/edit
 *  7. Set env vars (see .env.example)
 */

const axios = require('axios');

let _authClient = null;
let _configured = false;

const SHEET_NAME  = 'Leads';
const HEADER_ROW  = ['Name', 'Email', 'Phone', 'WhatsApp', 'Company', 'Website', 'Score', 'Job', 'Found At'];
const SCOPES      = ['https://www.googleapis.com/auth/spreadsheets'];

function isConfigured() {
  return !!(process.env.GOOGLE_SHEETS_ID && process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
}

async function getAccessToken() {
  if (!isConfigured()) return null;

  // Re-use client if already initialised
  if (_authClient) {
    const token = await _authClient.getAccessToken();
    return token.token;
  }

  try {
    const { JWT } = require('google-auth-library');
    let sa;
    try {
      sa = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    } catch {
      console.error('[Sheets] GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON');
      return null;
    }

    _authClient = new JWT({
      email:  sa.client_email,
      key:    sa.private_key,
      scopes: SCOPES,
    });

    await _authClient.authorize();
    const token = await _authClient.getAccessToken();
    _configured = true;
    return token.token;
  } catch (err) {
    console.error('[Sheets] Auth error:', err.message);
    return null;
  }
}

function sheetsUrl(range = '') {
  const id = process.env.GOOGLE_SHEETS_ID || '';
  return `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(range)}`;
}

function sheetPublicUrl() {
  const id = process.env.GOOGLE_SHEETS_ID || '';
  return id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : null;
}

/**
 * Ensure the header row exists in the sheet.
 * Only writes headers if the sheet is empty.
 */
async function ensureHeaders(token) {
  const sheetId = process.env.GOOGLE_SHEETS_ID;
  try {
    // Check A1 value
    const check = await axios.get(
      sheetsUrl(`${SHEET_NAME}!A1`),
      { headers: { Authorization: `Bearer ${token}` }, validateStatus: () => true }
    );

    const existing = check.data?.values?.[0]?.[0];
    if (existing === 'Name') return; // headers already there

    // Write header row
    await axios.put(
      sheetsUrl(`${SHEET_NAME}!A1:I1`) + '?valueInputOption=RAW',
      { values: [HEADER_ROW] },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    // Sheet tab might not exist — create it then retry
    try {
      await axios.post(
        `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}:batchUpdate`,
        {
          requests: [{
            addSheet: { properties: { title: SHEET_NAME } }
          }]
        },
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
      );
      await axios.put(
        sheetsUrl(`${SHEET_NAME}!A1:I1`) + '?valueInputOption=RAW',
        { values: [HEADER_ROW] },
        { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
      );
    } catch (e2) {
      console.error('[Sheets] Could not create sheet tab:', e2.message);
    }
  }
}

/**
 * Append an array of lead objects to the Google Sheet.
 * Silently no-ops if Sheets is not configured.
 */
async function appendLeads(leads, jobName = '') {
  if (!isConfigured() || !leads || leads.length === 0) return;

  const token = await getAccessToken();
  if (!token) return;

  try {
    await ensureHeaders(token);

    const now = new Date().toISOString();
    const values = leads.map(l => [
      l.name    || '',
      l.email   || '',
      l.phone   || '',
      l.whatsapp|| '',
      l.company || '',
      l.website || '',
      l.score   || 0,
      jobName,
      now,
    ]);

    await axios.post(
      sheetsUrl(`${SHEET_NAME}!A1:I1`) + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS',
      { values },
      { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }
    );

    console.log(`[Sheets] Appended ${leads.length} lead(s)`);
  } catch (err) {
    // Never let Sheets errors crash the scraper
    console.error('[Sheets] Append error:', err.response?.data?.error?.message || err.message);
  }
}

/**
 * Test the connection: returns { ok, url, email, error }
 */
async function testConnection() {
  if (!isConfigured()) {
    return { ok: false, error: 'Not configured. Set GOOGLE_SHEETS_ID and GOOGLE_SERVICE_ACCOUNT_JSON.' };
  }

  const token = await getAccessToken();
  if (!token) return { ok: false, error: 'Authentication failed. Check your service account JSON.' };

  try {
    const sheetId = process.env.GOOGLE_SHEETS_ID;
    const res = await axios.get(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}?fields=properties.title`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    let sa = {};
    try { sa = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON); } catch {}
    return {
      ok: true,
      sheetTitle: res.data?.properties?.title || 'Unknown',
      url: sheetPublicUrl(),
      email: sa.client_email || '',
    };
  } catch (err) {
    const msg = err.response?.data?.error?.message || err.message;
    return { ok: false, error: msg };
  }
}

function getStatus() {
  return {
    configured: isConfigured(),
    sheetId: process.env.GOOGLE_SHEETS_ID || null,
    url: sheetPublicUrl(),
  };
}

module.exports = { appendLeads, testConnection, getStatus, isConfigured };
