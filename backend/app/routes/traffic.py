from fastapi import APIRouter, Request, Response

router = APIRouter(prefix="/traffic", tags=["traffic"])


@router.get("/segments")
async def segments(request: Request, step: int = 0) -> Response:
    st = request.app.state.chrok
    raw_json = st.engine.get_traffic_segments(max(0, min(4, step)))
    return Response(content=raw_json, media_type="application/json")
