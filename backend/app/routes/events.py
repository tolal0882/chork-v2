import json
from typing import Any

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

router = APIRouter(prefix="/events", tags=["events"])


class TrackEventRequest(BaseModel):
    session_id: str
    action: str
    lat: float | None = None
    lng: float | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


@router.post("/track")
async def track(request: Request, req: TrackEventRequest) -> dict:
    st = request.app.state.chrok
    action = req.action.strip()
    session_id = req.session_id.strip()
    payload_str = json.dumps(req.payload)

    stored_postgres = False
    if st.db is not None:
        try:
            await st.db.execute(
                "INSERT INTO user_events (session_id, action, lat, lng, payload) VALUES ($1, $2, $3, $4, $5)",
                session_id,
                action,
                req.lat,
                req.lng,
                payload_str,
            )
            stored_postgres = True
        except Exception:
            pass

    stored_redis = False
    if st.redis is not None:
        try:
            entry = json.dumps({
                "session_id": session_id,
                "action": action,
                "lat": req.lat,
                "lng": req.lng,
                "payload": req.payload,
            })
            await st.redis.lpush("chrok:events:recent", entry)
            await st.redis.ltrim("chrok:events:recent", 0, 49)
            stored_redis = True
        except Exception:
            pass

    return {"ok": True, "stored_postgres": stored_postgres, "stored_redis": stored_redis}


@router.get("/recent")
async def recent(request: Request) -> list[dict]:
    st = request.app.state.chrok
    if st.redis is not None:
        try:
            items = await st.redis.lrange("chrok:events:recent", 0, 29)
            if items:
                out = []
                for raw in items:
                    try:
                        out.append(json.loads(raw))
                    except Exception:
                        pass
                if out:
                    return out
        except Exception:
            pass

    if st.db is not None:
        try:
            rows = await st.db.fetch(
                "SELECT session_id, action, lat, lng, payload, occurred_at::text AS ts "
                "FROM user_events ORDER BY id DESC LIMIT 30"
            )
            out = []
            for r in rows:
                try:
                    p = json.loads(r["payload"] or "{}")
                except Exception:
                    p = {}
                out.append({
                    "session_id": r["session_id"] or "",
                    "action": r["action"] or "",
                    "lat": r["lat"],
                    "lng": r["lng"],
                    "payload": p,
                    "ts": r["ts"] or "",
                })
            return out
        except Exception:
            pass

    return []
