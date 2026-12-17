import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager

import httpx
from chrok_core import ChrokEngine
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Config
from app.routes import auth, events, flood, health, places, routes, traffic
from app.services.db import init_postgres, init_redis
from app.services.poi_search import PoiSearch
from app.services.weather import fallback_nowcast, phnom_penh_time, refresh_rain_nowcast

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")
logger = logging.getLogger("chrok.app")


class AppRuntime:
    def __init__(self, cfg: Config, engine: ChrokEngine, pois: PoiSearch):
        self.cfg = cfg
        self.engine = engine
        self.stats = json.loads(engine.stats())
        self.pois = pois
        self.http = httpx.AsyncClient()
        self.db = None
        self.redis = None
        self.users: dict[str, dict] = {
            "demo@chrok.app": {
                "full_name": "Demo Rider",
                "username": "demo",
                "email": "demo@chrok.app",
                "phone": "12345678",
                "password": "demo",
            }
        }
        self.rain_nowcast = fallback_nowcast(self.stats["hourly_mean_mm_hr"])
        self.rain_fetched_at: float = 0.0
        self.online_rain_bias: float = 0.0
        self.live_ticks: int = 0
        self.last_tick_ms: float = 0.0
        self.last_tick_unix_s: int = int(time.time())


async def live_prediction_loop(st: AppRuntime) -> None:
    """Recompute flood depth & traffic across ALL Greater Phnom Penh road edges every 2 seconds."""
    while True:
        try:
            hour, _, is_weekend = phnom_penh_time()
            steps = st.rain_nowcast.get("steps_mm_per_hr") or [0.0] * 5
            _, elapsed_ms = st.engine.tick_predictions([float(x) for x in steps[:5]], hour, is_weekend)
            st.live_ticks += 1
            st.last_tick_ms = elapsed_ms
            st.last_tick_unix_s = int(time.time())
        except Exception as exc:
            logger.warning("2s live prediction tick error: %s", exc)
        await asyncio.sleep(2.0)


async def live_weather_loop(st: AppRuntime) -> None:
    """Sync live Open-Meteo rainfall + online MLP residual bias calibration every 15 seconds."""
    weather_ticks = 0
    while True:
        try:
            rain = await refresh_rain_nowcast(st)
            weather_ticks += 1
            if (weather_ticks == 1 or weather_ticks % 20 == 0) and st.db is not None:
                try:
                    await st.db.execute(
                        "INSERT INTO rainfall_logs (mm_per_hr, next_hour_mm_hr, bias_mm_hr, source) VALUES ($1, $2, $3, $4)",
                        float(rain["mm_per_hr"]),
                        float(rain["model_next_hour_mm_hr"]),
                        float(st.online_rain_bias),
                        str(rain["source"]),
                    )
                except Exception:
                    pass
        except Exception as exc:
            logger.warning("15s weather sync error: %s", exc)
        await asyncio.sleep(15.0)


@asynccontextmanager
async def lifespan(app: FastAPI):
    cfg = Config.from_env()
    t0 = time.perf_counter()
    engine = ChrokEngine(str(cfg.models_dir))
    pois = PoiSearch(cfg.models_dir / "phnom_penh_pois.sqlite")
    st = AppRuntime(cfg, engine, pois)
    st.db = await init_postgres(cfg.database_url)
    st.redis = await init_redis(cfg.redis_url)
    app.state.chrok = st

    load_ms = (time.perf_counter() - t0) * 1000.0
    logger.info(
        "Chrok Python FastAPI + Rust PyO3 ready in %.1f ms (%d nodes, %d road edges, %d POIs)",
        load_ms,
        st.stats["road_nodes"],
        st.stats["road_edges"],
        pois.total_count,
    )

    pred_task = asyncio.create_task(live_prediction_loop(st))
    weather_task = asyncio.create_task(live_weather_loop(st))
    try:
        yield
    finally:
        pred_task.cancel()
        weather_task.cancel()
        await st.http.aclose()
        if st.redis is not None:
            await st.redis.aclose()
        if st.db is not None:
            await st.db.close()


app = FastAPI(title="Chrok Phnom Penh Flood & Routing API", version="2.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Route-Time-Ms"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(events.router)
app.include_router(flood.router)
app.include_router(places.router)
app.include_router(routes.router)
app.include_router(traffic.router)
