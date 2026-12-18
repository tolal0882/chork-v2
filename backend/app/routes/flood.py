import asyncio
import math

from fastapi import APIRouter, HTTPException, Request, Response

from app.services.weather import get_rain_nowcast

router = APIRouter(prefix="/flood", tags=["flood"])


@router.get("/rain")
async def rain_nowcast(request: Request) -> dict:
    st = request.app.state.chrok
    return await get_rain_nowcast(st)


@router.get("/spots")
async def spots(request: Request) -> Response:
    st = request.app.state.chrok
    rain = await get_rain_nowcast(st)
    steps = rain.get("steps_mm_per_hr") or [0.0] * 5
    clean_steps = [float(x) if math.isfinite(float(x)) else 0.0 for x in steps[:5]]
    raw_json = await asyncio.to_thread(st.engine.predict_spots, clean_steps)
    return Response(content=raw_json, media_type="application/json")


@router.get("/impact")
async def impact(request: Request, step: int = 0, rain_mm: float | None = None) -> Response:
    st = request.app.state.chrok
    if rain_mm is not None and (not math.isfinite(rain_mm) or rain_mm < 0.0 or rain_mm > 500.0):
        raise HTTPException(status_code=422, detail="rain_mm must be a finite number between 0 and 500")
    s = max(0, min(4, step))
    rain = await get_rain_nowcast(st)
    steps = rain.get("steps_mm_per_hr") or [rain.get("mm_per_hr", 0.0)] * 5
    rain_now = float(rain_mm) if rain_mm is not None else float(steps[s] if s < len(steps) else rain.get("mm_per_hr", 0.0))
    if not math.isfinite(rain_now) or rain_now < 0.0:
        rain_now = 0.0
    rain_3h = rain_now * (1.2 + 0.35 * s)
    raw_json = await asyncio.to_thread(st.engine.predict_impact, rain_now, rain_3h)
    return Response(content=raw_json, media_type="application/json")
