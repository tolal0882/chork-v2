# Chrok (ច្រក)

**Live app: [chork-v2.vercel.app](https://chork-v2.vercel.app/)**

Chrok is a mobile-first, flood-aware navigation app for Phnom Penh. It shows
predicted street flooding, compares a fast route with a drier one, finds
covered shelter nearby, and guides riders turn by turn, in English and Khmer.

## Features

- **Flood map:** street-shaped flood areas, rain radar, and a draggable
  forecast timeline from `Now` to `+60` minutes.
- **Waterline gauge:** flood depth shown against your vehicle (motorbike,
  car, tuk-tuk, or walking) instead of raw centimetres.
- **Flood-aware routing:** a best route ("Plov Chrok"), a fastest route, and
  a balanced alternative, each with its maximum expected water depth.
- **Navigation:** turn-by-turn guidance from your live GPS position, with a
  Water Ahead display for flooded stretches on the route.
- **Places:** search across about 7,500 Phnom Penh places, plus nearby
  shelters, petrol stations, and markets.
- **Map styles:** the custom Chrok Monsoon style (Monsoon Mist by day,
  Midnight Monsoon at night) or OpenStreetMap, with Khmer map labels.
- **Settings:** English / Khmer, System / Day / Night themes, and a 0–100%
  Liquid Glass slider.
- **PWA:** installable on phones, with a service worker for offline loading.

## How it works

| Part | Stack | Hosted on |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, MapLibre GL | Vercel |
| Backend | Python FastAPI with a Rust core (PyO3) | Railway |

The backend loads a road graph of Greater Phnom Penh (about 142k nodes) and
small neural models for rainfall, flood depth, traffic, flood impact, and
route cost. It refreshes live weather from Open-Meteo and serves flood,
traffic, place, routing, and auth endpoints. Postgres and Redis are optional;
without them the backend uses built-in fallbacks.

The training and data-building scripts live in `backend/pipeline/`.

## Run locally

### Frontend

```bash
cd frontend
pnpm install
pnpm dev
```

The frontend opens at http://localhost:5173 and uses the hosted Railway
backend by default. To use a local backend instead:

```bash
cd frontend
VITE_API_URL=http://localhost:8000 pnpm dev
```

Other useful commands: `pnpm typecheck`, `pnpm build`, `pnpm preview`.

### Backend

Requires Python 3.12 and a Rust toolchain. (The Rust core does not build on
Python 3.14 yet.)

```bash
cd backend
uv venv -p 3.12 .venv
uv pip install -p .venv maturin -r requirements.txt
cd rust_core && VIRTUAL_ENV=../.venv ../.venv/bin/maturin develop --release --uv && cd ..
.venv/bin/uvicorn app.main:app --port 8000
```

Check it at http://localhost:8000/health.

To run the backend with Postgres and Redis instead, use Docker:

```bash
cd backend
docker compose up
```

## More

See [`frontend/README.md`](frontend/README.md) for the frontend source
structure, session behavior, PWA details, and deployment notes.
