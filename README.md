# WebReviewer — Compliance-Focused Dark Web Monitor

A legitimate, OSINT-based dark web and breach monitoring platform with an Apple-inspired UI.

---

## Architecture

```
webreviewer/
├── backend/                   # FastAPI (Python)
│   ├── core/                  # Config, database, JWT security
│   ├── models/                # SQLAlchemy ORM models
│   ├── schemas/               # Pydantic request/response schemas
│   ├── routers/               # API route handlers
│   │   ├── auth.py            # POST /auth/login, /register, GET /auth/me
│   │   ├── keywords.py        # CRUD /keywords
│   │   ├── findings.py        # GET/PATCH /findings, POST /findings/scan
│   │   └── dashboard.py       # GET /dashboard
│   └── services/
│       ├── matcher.py         # Exact / regex / fuzzy matching engine
│       ├── risk_scorer.py     # 0-100 risk score + level assignment
│       ├── osint_sources.py   # HIBP, IntelX, Shodan, VirusTotal connectors
│       └── alerting.py        # Email, Slack, webhook dispatch
│
└── frontend/                  # React + Tailwind + Framer Motion
    └── src/
        ├── components/
        │   ├── ui/            # Card, Modal, Toggle, RiskBadge, EmptyState
        │   ├── layout/        # Sidebar, Header, AppLayout
        │   └── charts/        # TrendChart (AreaChart), RiskBarChart
        ├── pages/             # Dashboard, Alerts, Keywords, Explorer, Settings, Login
        └── lib/               # axios API client, Zustand stores
```

---

## Quick Start (Local Dev)

### Prerequisites
- Python 3.12+
- Node.js 20+
- PostgreSQL 15+ running locally (or use Docker)

### 1. Clone & configure

```bash
cd webreviewer
```

### 2. Backend

```bash
cd backend
cp .env.example .env
# Edit .env — set DATABASE_URL and any API keys you have

python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt

uvicorn main:app --reload --port 8000
```

API docs available at `http://localhost:8000/docs`

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
# Opens at http://localhost:5173
```

---

## Docker Compose (Full Stack)

```bash
cp backend/.env.example backend/.env
# Edit backend/.env with your API keys

docker compose up --build
```

| Service   | URL                        |
|-----------|----------------------------|
| Frontend  | http://localhost:5173       |
| Backend   | http://localhost:8000       |
| API Docs  | http://localhost:8000/docs  |

---

## API Endpoints

| Method | Path                        | Description                  |
|--------|-----------------------------|------------------------------|
| POST   | `/auth/register`            | Create account               |
| POST   | `/auth/login`               | Get JWT tokens               |
| GET    | `/auth/me`                  | Current user profile         |
| GET    | `/dashboard`                | Stats + 7-day trend          |
| GET    | `/keywords`                 | List monitored keywords      |
| POST   | `/keywords`                 | Add keyword                  |
| PATCH  | `/keywords/{id}`            | Update keyword               |
| DELETE | `/keywords/{id}`            | Remove keyword               |
| GET    | `/findings`                 | List findings (filterable)   |
| GET    | `/findings/stats`           | Counts by risk/status        |
| PATCH  | `/findings/{id}/status`     | Update finding status        |
| POST   | `/findings/scan`            | Trigger on-demand OSINT scan |

---

## OSINT Sources (All Lawful)

| Source             | Data Type                   | Requires Key    |
|--------------------|-----------------------------|-----------------|
| HaveIBeenPwned     | Email breach / paste lookup | Yes (free)      |
| IntelX             | Dark web index search       | Yes (free tier) |
| Shodan             | Internet exposure / banners | Yes (free tier) |
| VirusTotal         | Domain / URL intelligence   | Yes (free)      |

Get API keys at:
- HIBP: https://haveibeenpwned.com/API/Key
- IntelX: https://intelx.io/account?tab=developer
- Shodan: https://account.shodan.io
- VirusTotal: https://www.virustotal.com/gui/join-us

---

## Risk Scoring

Findings are scored 0-100 and bucketed into four levels:

| Score   | Level    | Color   |
|---------|----------|---------|
| 80-100  | Critical | Red     |
| 60-79   | High     | Orange  |
| 35-59   | Medium   | Amber   |
| 0-34    | Low      | Green   |

Score factors: source type, match confidence, keyword category, content signals (PII/credential keywords in snippet).

---

## Design System

| Token      | Light       | Dark        |
|------------|-------------|-------------|
| Background | `#f8fafc`   | `#090912`   |
| Surface    | `#ffffff`   | `#11111e`   |
| Surface-2  | `#f1f5f9`   | `#181828`   |
| Border     | `#e2e8f0`   | `#26263c`   |
| Brand      | `#6366f1`   | `#818cf8`   |
| Critical   | `#ef4444`   | same        |
| High       | `#f97316`   | same        |
| Medium     | `#f59e0b`   | same        |
| Low        | `#10b981`   | same        |

Font: system font stack (`-apple-system, BlinkMacSystemFont, SF Pro Display, ...`)
Border radius: 12px (cards), 8-10px (inputs/buttons), 999px (badges)
