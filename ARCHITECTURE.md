# WebReviewer Architecture

## High-Level Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          Docker Compose Orchestration                        │
│                                                                             │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                     FRONTEND  (port 5173)                             │  │
│  │                     React 18 + TypeScript + Vite                      │  │
│  │                                                                       │  │
│  │  ┌─────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌────────────┐  │  │
│  │  │Dashboard│ │ Alerts   │ │Keywords  │ │Explorer  │ │ Settings   │  │  │
│  │  └────┬────┘ └────┬─────┘ └────┬─────┘ └────┬─────┘ └─────┬──────┘  │  │
│  │       └───────────┴────────────┴─────────────┴─────────────┘         │  │
│  │                              │                                        │  │
│  │  ┌──────────────┐  ┌────────┴────────┐  ┌──────────────────────────┐ │  │
│  │  │ Zustand Store│  │  Axios Client   │  │  TailwindCSS + Framer   │ │  │
│  │  │ (auth + UI)  │  │  (JWT intercept)│  │  Motion (animations)    │ │  │
│  │  └──────────────┘  └────────┬────────┘  └──────────────────────────┘ │  │
│  └─────────────────────────────┼─────────────────────────────────────────┘  │
│                                │ HTTP (REST/JSON)                            │
│                                ▼                                            │
│  ┌───────────────────────────────────────────────────────────────────────┐  │
│  │                     BACKEND  (port 8000)                              │  │
│  │                     FastAPI + Uvicorn (Python 3.12)                   │  │
│  │                                                                       │  │
│  │  ┌─────────────────────── API Routers ───────────────────────────┐   │  │
│  │  │  /auth    /keywords   /findings   /dashboard                  │   │  │
│  │  │  /spider  /tor        /assets                                 │   │  │
│  │  └──────────────────────────┬────────────────────────────────────┘   │  │
│  │                             │                                         │  │
│  │  ┌──────────┐  ┌───────────┴───────────┐  ┌───────────────────────┐  │  │
│  │  │ Security │  │      Services         │  │    Core               │  │  │
│  │  │ (JWT +   │  │                       │  │                       │  │  │
│  │  │  bcrypt) │  │  ┌─────────────────┐  │  │  config.py (Pydantic) │  │  │
│  │  └──────────┘  │  │  matcher.py     │  │  │  database.py (SQLAlch)│  │  │
│  │                │  │  (exact/regex/  │  │  │  security.py (JWT)    │  │  │
│  │                │  │   fuzzy match)  │  │  └───────────────────────┘  │  │
│  │                │  ├─────────────────┤  │                             │  │
│  │                │  │  risk_scorer.py │  │                             │  │
│  │                │  │  (0-100 score)  │  │                             │  │
│  │                │  ├─────────────────┤  │                             │  │
│  │                │  │  sentiment.py   │  │                             │  │
│  │                │  │  (VADER NLP)    │  │                             │  │
│  │                │  ├─────────────────┤  │                             │  │
│  │                │  │  spider.py      │  │                             │  │
│  │                │  │  (async crawler)│  │                             │  │
│  │                │  ├─────────────────┤  │                             │  │
│  │                │  │  alerting.py    │  │                             │  │
│  │                │  │  (email/Slack)  │  │                             │  │
│  │                │  ├─────────────────┤  │                             │  │
│  │                │  │ osint_sources.py│  │                             │  │
│  │                │  │ (HIBP/Shodan/  │  │                             │  │
│  │                │  │  IntelX/VT)    │  │                             │  │
│  │                │  └─────────────────┘  │                             │  │
│  │                └───────────────────────┘                             │  │
│  └──────────┬──────────────────┬──────────────────────┬─────────────────┘  │
│             │                  │                      │                     │
│             ▼                  ▼                      ▼                     │
│  ┌──────────────────┐ ┌───────────────┐  ┌────────────────────────────┐    │
│  │   PostgreSQL 15  │ │   Redis 7     │  │       Tor Proxy            │    │
│  │   (port 5432)    │ │  (port 6379)  │  │   (SOCKS: 9050)           │    │
│  │                  │ │               │  │   (Control: 9051)          │    │
│  │  ┌────────────┐  │ │  Sessions &   │  │                            │    │
│  │  │ users      │  │ │  Rate Limits  │  │  Dark web crawling via     │    │
│  │  │ keywords   │  │ │               │  │  SOCKS5 proxy + stem       │    │
│  │  │ findings   │  │ └───────────────┘  └──────────┬─────────────────┘    │
│  │  │ assets     │  │                               │                      │
│  │  │ crawl_jobs │  │                               │                      │
│  │  │ crawled_   │  │                               ▼                      │
│  │  │  pages     │  │                    ┌─────────────────────┐           │
│  │  └────────────┘  │                    │   Tor Network       │           │
│  └──────────────────┘                    │   (.onion sites)    │           │
│                                          └─────────────────────┘           │
└─────────────────────────────────────────────────────────────────────────────┘

                        External OSINT APIs
            ┌──────────────────────────────────────────┐
            │  ┌──────────┐  ┌──────────┐  ┌────────┐ │
            │  │  HIBP    │  │  Shodan  │  │IntelX  │ │
            │  │  (breach │  │  (infra  │  │(dark   │ │
            │  │  lookup) │  │  recon)  │  │ web)   │ │
            │  └──────────┘  └──────────┘  └────────┘ │
            │         ┌──────────┐                     │
            │         │VirusTotal│                     │
            │         │(malware/ │                     │
            │         │ domains) │                     │
            │         └──────────┘                     │
            └──────────────────────────────────────────┘
```

## Data Flow: OSINT Scan

```
User triggers scan
       │
       ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│  Frontend    │────▶│  /findings/  │────▶│  osint_sources.py│
│  (scan btn)  │     │  scan        │     │  (parallel API   │
└──────────────┘     └──────────────┘     │   queries)       │
                                          └────────┬─────────┘
                                                   │
                     ┌─────────────────────────────┘
                     ▼
              ┌──────────────┐     ┌──────────────┐     ┌───────────────┐
              │  matcher.py  │────▶│ risk_scorer.py│────▶│ sentiment.py  │
              │  (match      │     │ (compute 0-   │     │ (VADER NLP    │
              │   keywords)  │     │  100 score)   │     │  analysis)    │
              └──────────────┘     └──────────────┘     └───────┬───────┘
                                                                │
                     ┌──────────────────────────────────────────┘
                     ▼
              ┌──────────────┐     ┌──────────────┐
              │  DB: Create  │────▶│  alerting.py  │
              │  Finding     │     │  (email/Slack/ │
              │  records     │     │   webhook)     │
              └──────────────┘     └───────────────┘
```

## Data Flow: Web Spider

```
User starts crawl job
       │
       ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│  Frontend    │────▶│  /spider/    │────▶│  spider.py       │
│  (start job) │     │  jobs        │     │  (async crawler) │
└──────────────┘     └──────────────┘     └────────┬─────────┘
                                                   │
                                          ┌────────┴─────────┐
                                          │  For each page:  │
                                          │                  │
                                          ▼                  ▼
                                   ┌────────────┐    ┌─────────────┐
                                   │ Direct HTTP│    │ Via Tor     │
                                   │ (clearnet) │    │ (dark web)  │
                                   └──────┬─────┘    └──────┬──────┘
                                          │                 │
                                          └────────┬────────┘
                                                   ▼
                                          ┌──────────────────┐
                                          │  Match keywords  │
                                          │  Extract snippets│
                                          │  Analyze sentiment│
                                          │  Score risk      │
                                          └────────┬─────────┘
                                                   ▼
                                          ┌──────────────────┐
                                          │  Store results:  │
                                          │  crawled_pages + │
                                          │  findings        │
                                          └──────────────────┘
```

## Risk Scoring Model

```
  Score (0-100)
  │
  ├── Source Type Weight (0-40 pts)
  │   ├── breach_database ──────── 40
  │   ├── pastebin ─────────────── 30
  │   ├── dark_web ─────────────── 35
  │   └── news / surface_web ──── 10-15
  │
  ├── Match Confidence (0-30 pts)
  │   ├── exact match ──────────── 30
  │   ├── regex match ──────────── 25
  │   └── fuzzy (by score) ────── 0-20
  │
  ├── Content Signals (0-20 pts)
  │   ├── PII keywords found ──── +10
  │   └── credential patterns ─── +10
  │
  └── Category Boost (0-10 pts)
      ├── credential / pii ────── +10
      ├── financial ────────────── +8
      └── brand / domain ──────── +5

  Risk Levels:
  ┌──────────┬───────────┬─────────┐
  │ Critical │  80-100   │  Red    │
  │ High     │  60-79    │  Orange │
  │ Medium   │  35-59    │  Amber  │
  │ Low      │  0-34     │  Green  │
  └──────────┴───────────┴─────────┘
```

## Database Schema

```
┌──────────────┐       ┌──────────────┐       ┌──────────────────┐
│    users     │       │   keywords   │       │    findings      │
├──────────────┤       ├──────────────┤       ├──────────────────┤
│ id (PK)      │◀──┐   │ id (PK)      │◀──┐   │ id (PK)          │
│ email        │   │   │ term         │   │   │ title            │
│ hashed_pass  │   │   │ match_type   │   │   │ snippet          │
│ is_superuser │   │   │ category     │   │   │ source / url     │
│ created_at   │   │   │ is_active    │   │   │ risk_score (0-100│
│              │   │   │ owner_id(FK)─┼───┘   │ risk_level       │
│              │   │   │ created_at   │       │ sentiment        │
│              │   │   └──────────────┘       │ status           │
│              │   │                           │ keyword_id (FK)──┼──▶ keywords
│              │   │                           │ owner_id (FK)────┼──┘
│              │   │                           │ found_at         │
│              │   │                           └──────────────────┘
│              │   │
│              │   │   ┌──────────────┐       ┌──────────────────┐
│              │   │   │  crawl_jobs  │       │  crawled_pages   │
│              │   │   ├──────────────┤       ├──────────────────┤
│              │   │   │ id (PK)      │◀──┐   │ id (PK)          │
│              │   │   │ seed_url     │   │   │ url              │
│              │   │   │ max_depth    │   │   │ title            │
│              │   │   │ status       │   │   │ snippet          │
│              │   │   │ pages_found  │   │   │ sentiment        │
│              │   │   │ pages_crawled│   │   │ matched_keywords │
│              │   │   │ use_tor      │   │   │ job_id (FK)──────┼──▶ crawl_jobs
│              │   └──▶│ owner_id(FK) │   │   │ crawled_at       │
│              │       │ started_at   │   │   └──────────────────┘
│              │       └──────────────┘   │
│              │                           │
│              │   ┌──────────────┐        │
│              │   │    assets    │        │
│              │   ├──────────────┤        │
│              │   │ id (PK)      │        │
│              │   │ asset_type   │        │
│              │   │ identifier   │        │
│              │   │ enc_password │        │
│              │   │ notes        │        │
│              └──▶│ owner_id(FK) │        │
│                  │ created_at   │        │
│                  └──────────────┘        │
└──────────────┘                           │
```

## Tech Stack Summary

| Layer | Technology | Purpose |
|---|---|---|
| **Frontend** | React 18 + TypeScript + Vite | SPA with client-side routing |
| **State** | Zustand + localStorage | Auth & UI state persistence |
| **Styling** | TailwindCSS + Framer Motion | Utility CSS + animations |
| **HTTP Client** | Axios | REST calls with JWT interceptor |
| **Backend** | FastAPI + Uvicorn | Async Python REST API |
| **ORM** | SQLAlchemy 2.0 + Alembic | Async DB access + migrations |
| **Auth** | JWT (python-jose) + bcrypt | Stateless authentication |
| **Matching** | thefuzz + regex | Multi-mode keyword matching |
| **NLP** | VADER Sentiment | Content sentiment analysis |
| **Crawling** | httpx + Parsel | Async web spider |
| **Dark Web** | Tor (stem) + SOCKS5 | .onion site access |
| **Alerts** | aiosmtplib + Slack SDK | Multi-channel notifications |
| **Database** | PostgreSQL 15 / SQLite | Primary data store |
| **Cache** | Redis 7 | Sessions & rate limiting |
| **Infra** | Docker Compose | Multi-service orchestration |
