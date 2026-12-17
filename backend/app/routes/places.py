from fastapi import APIRouter, Request, Response

router = APIRouter(prefix="/places", tags=["places"])


@router.get("/all")
async def all_places(request: Request) -> Response:
    st = request.app.state.chrok
    raw_json = st.engine.get_seed_places()
    return Response(content=raw_json, media_type="application/json")


@router.get("/search")
async def search_places(
    request: Request,
    q: str = "",
    category: str | None = None,
    limit: int = 30,
) -> list[dict]:
    st = request.app.state.chrok
    return st.pois.search(q, category=category, limit=limit)


@router.get("/nearby")
async def nearby_places(
    request: Request,
    lat: float = 11.5564,
    lng: float = 104.9282,
    category: str | None = None,
    limit: int = 25,
) -> list[dict]:
    st = request.app.state.chrok
    return st.pois.nearby(lat, lng, category=category, limit=limit)
