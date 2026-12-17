import time

from fastapi import APIRouter, Request, Response
from pydantic import BaseModel

router = APIRouter(prefix="/routes", tags=["routes"])


class RouteRequest(BaseModel):
    origin_lat: float
    origin_lng: float
    dest_lat: float
    dest_lng: float
    vehicle: str = "moto"
    step: int = 0


@router.post("/plan")
async def plan(request: Request, payload: RouteRequest) -> Response:
    st = request.app.state.chrok
    t0 = time.perf_counter()
    raw_json = st.engine.plan_routes(
        payload.origin_lat,
        payload.origin_lng,
        payload.dest_lat,
        payload.dest_lng,
        payload.vehicle,
        max(0, min(4, payload.step)),
    )
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return Response(
        content=raw_json,
        media_type="application/json",
        headers={"X-Route-Time-Ms": f"{elapsed_ms:.2f}"},
    )
