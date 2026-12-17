import os
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Config:
    port: int
    jwt_secret: str
    database_url: str | None
    redis_url: str | None
    phnom_penh_lat: float
    phnom_penh_lng: float
    models_dir: Path

    @classmethod
    def from_env(cls) -> "Config":
        default_models = Path(__file__).resolve().parents[1] / "models"
        models_dir = Path(os.environ.get("MODELS_DIR", str(default_models)))
        db_url = (os.environ.get("DATABASE_URL") or "").strip() or None
        redis_url = (os.environ.get("REDIS_URL") or "").strip() or None
        return cls(
            port=int(os.environ.get("PORT", "8000")),
            jwt_secret=os.environ.get("JWT_SECRET", "chrok-phnom-penh-flood-routing-secret"),
            database_url=db_url,
            redis_url=redis_url,
            phnom_penh_lat=float(os.environ.get("PHNOM_PENH_LAT", "11.5564")),
            phnom_penh_lng=float(os.environ.get("PHNOM_PENH_LNG", "104.9282")),
            models_dir=models_dir,
        )
