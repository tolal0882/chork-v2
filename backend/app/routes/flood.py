from fastapi import APIRouter, Request, Response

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
    raw_json = st.engine.predict_spots([float(x) for x in steps[:5]])
    return Response(content=raw_json, media_type="application/json")


@router.get("/impact")
async def impact(request: Request, step: int = 0, rain_mm: float | None = None) -> Response:
    st = request.app.state.chrok
    s = max(0, min(4, step))
    rain = await get_rain_nowcast(st)
    steps = rain.get("steps_mm_per_hr") or [rain.get("mm_per_hr", 0.0)] * 5
    rain_now = float(rain_mm) if rain_mm is not None else float(steps[s] if s < len(steps) else rain.get("mm_per_hr", 0.0))
    rain_3h = rain_now * (1.2 + 0.35 * s)
    raw_json = st.engine.predict_impact(rain_now, rain_3h)
    return Response(content=raw_json, media_type="application/json")
