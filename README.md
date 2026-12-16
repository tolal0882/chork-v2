# Chrok (ច្រក)

Chrok is a mobile-first flood-aware navigation frontend for Phnom Penh. It
demonstrates how a commuter can inspect predicted street flooding, compare a
fast route with a drier alternative, find nearby shelter, and follow simulated
turn-by-turn guidance.

## Current application

The repository contains a React + TypeScript + Vite progressive web app with:

- a complete demo login, registration, recovery, and verification interface;
- a MapLibre 3D map using OpenFreeMap and OpenStreetMap map data;
- bundled Phnom Penh landmarks, shelters, flood hotspots, traffic roads, and
  fallback route geometry;
- `Now`, `+15`, `+30`, and `+45` minute flood forecast views;
- fast and dry route comparison with motorbike, car, tuk-tuk, and walking modes;
- simulated navigation, flood/radar/traffic layers, English/Khmer, light/dark
  themes, and responsive phone/desktop layouts;
- a production service worker and installable web-app manifest.

Flood depths, traffic values, and routes are currently **demo data bundled in
the frontend**. There is no live NASA feed, prediction model, routing API, or
authentication backend in this repository.

## Run locally

```bash
cd frontend
pnpm install
pnpm dev
```

Other useful commands:

```bash
pnpm typecheck
pnpm build
pnpm preview
```

See [`frontend/README.md`](frontend/README.md) for the source structure,
session behavior, backend integration seams, PWA behavior, and deployment
details.
