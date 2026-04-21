# Development Guide

## Quick Start

```bash
# Install all dependencies
bash scripts/build.sh

# Start dev servers (API on :3001, frontend on :5173)
bash scripts/dev.sh
```

Or manually:

```bash
npm install
cd server && npm install && cd ..
cd frontend && npm install && cd ..
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Scripts

| Script | Description |
|--------|-------------|
| `bash scripts/dev.sh` | Install deps (if needed) and start dev servers |
| `bash scripts/build.sh` | Install all deps and compile the React frontend |
| `bash scripts/start.sh` | Build (if needed) and start production server |

npm equivalents:

| Command | Description |
|---------|-------------|
| `npm run dev` | Start both API + frontend dev servers |
| `npm run server:dev` | API server only (with nodemon) |
| `npm run client` | Frontend dev server only |
| `npm run build` | Build frontend to `frontend/dist/` |
| `npm run start` | Start production server |
| `npm run cli` | Run CLI scraper against `websites.txt` |

---

## Project Structure

```
contact-finder/
├── server/               # Express API (port 3001)
│   ├── index.js          # Entry point
│   ├── db/               # Database layer (MongoDB or local JSON)
│   ├── routes/           # REST route handlers
│   └── services/         # Scraper service + SSE streaming
├── frontend/             # React + Vite + Tailwind (port 5173 in dev)
│   └── src/
│       ├── pages/        # Dashboard, Jobs, Leads, Settings
│       ├── components/   # Shared UI components
│       └── api/          # API client
├── utils/                # Shared scraper utilities
├── scripts/              # Dev, build, and start shell scripts
├── data/                 # Runtime: persisted job + lead data
├── results/              # Runtime: CLI CSV output
├── retry/                # Runtime: failed URLs from CLI runs
├── crawler.js            # Web crawler (shared by CLI + API)
├── extractor.js          # Contact extractor (shared)
├── config.js             # Crawler settings
├── index.js              # CLI entry point
├── Dockerfile            # Production container image
├── render.yaml           # Render.com deployment config
└── .env.example          # Environment variable template
```

---

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/jobs | List all jobs |
| POST | /api/jobs | Create & start scrape job |
| GET | /api/jobs/:id | Get job details |
| GET | /api/jobs/:id/progress | SSE live progress stream |
| POST | /api/jobs/:id/stop | Stop running job |
| DELETE | /api/jobs/:id | Delete job + leads |
| GET | /api/leads | List leads (with filters) |
| GET | /api/leads/export | Download CSV |
| GET | /api/leads/stats | Aggregate statistics |
| DELETE | /api/leads/:id | Delete single lead |
| GET | /api/health | Health check |

---

## Environment Variables

Copy `.env.example` to `.env` and fill in the values.

| Variable | Required | Description |
|----------|----------|-------------|
| `PORT` | No | API server port (default: 3001) |
| `NODE_ENV` | No | `development` or `production` |
| `MONGODB_URI` | No | MongoDB connection string (falls back to local JSON) |
| `GOOGLE_SHEETS_ID` | No | Google Sheet ID for sync |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | No | Service account credentials JSON |
| `FRONTEND_URL` | No | Prod frontend URL for CORS (e.g. Render URL) |

---

## Docker

```bash
# Build image
docker build -t contact-finder .

# Run container
docker run -p 3001:3001 --env-file .env contact-finder
```
