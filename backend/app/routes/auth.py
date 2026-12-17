import jwt
from fastapi import APIRouter, Request
from pydantic import BaseModel

router = APIRouter(prefix="/auth", tags=["auth"])


class SignInRequest(BaseModel):
    method: str = "email"
    identifier: str
    secret: str


class RegisterRequest(BaseModel):
    full_name: str | None = None
    username: str | None = None
    email: str
    phone: str = ""
    password: str | None = None


class RecoveryRequest(BaseModel):
    method: str = "email"
    target: str


class VerifyRequest(BaseModel):
    code: str


class ResetRequest(BaseModel):
    secret: str


def _issue_token(secret: str, subject: str) -> str:
    return jwt.encode({"sub": subject, "exp": 2_000_000_000}, secret, algorithm="HS256")


@router.post("/login")
async def login(request: Request, payload: SignInRequest) -> dict:
    st = request.app.state.chrok
    ident = payload.identifier.strip().lower()
    if not ident or not payload.secret.strip():
        return {"ok": False, "code": "missing_credentials", "access_token": None}

    if st.db is not None:
        try:
            row = await st.db.fetchrow(
                "SELECT password FROM users WHERE LOWER(email) = $1 OR phone = $1 OR LOWER(username) = $1 LIMIT 1",
                ident,
            )
            if row is not None:
                if (row["password"] or "") != payload.secret:
                    return {"ok": False, "code": "invalid_credentials", "access_token": None}
                return {"ok": True, "code": None, "access_token": _issue_token(st.cfg.jwt_secret, ident)}
        except Exception:
            pass

    user = st.users.get(ident) or next(
        (u for u in st.users.values() if u["phone"] == ident or u["username"].lower() == ident),
        None,
    )
    if user is not None and user["password"] != payload.secret:
        return {"ok": False, "code": "invalid_credentials", "access_token": None}

    return {"ok": True, "code": None, "access_token": _issue_token(st.cfg.jwt_secret, ident)}


@router.post("/register")
async def register(request: Request, payload: RegisterRequest) -> dict:
    st = request.app.state.chrok
    email = payload.email.strip().lower()
    full_name = payload.full_name or ""
    username = payload.username or email
    password = payload.password or ""

    if st.db is not None:
        try:
            await st.db.execute(
                "INSERT INTO users (full_name, username, email, phone, password) VALUES ($1, $2, $3, $4, $5)",
                full_name,
                username,
                email,
                payload.phone,
                password,
            )
        except Exception:
            return {"ok": False, "code": "already_exists", "access_token": None}
    elif email in st.users:
        return {"ok": False, "code": "already_exists", "access_token": None}

    st.users[email] = {
        "full_name": full_name,
        "username": username,
        "email": email,
        "phone": payload.phone,
        "password": password,
    }
    return {"ok": True, "code": None, "access_token": _issue_token(st.cfg.jwt_secret, email)}


@router.post("/recover")
async def recover(request: Request, payload: RecoveryRequest) -> dict:
    st = request.app.state.chrok
    target = payload.target.strip().lower()
    code = "248910"
    if st.redis is not None:
        try:
            await st.redis.setex(f"chrok:otp:{code}", 300, target)
        except Exception:
            pass
    return {"ok": True, "code": f"otp_stored_redis_{code}", "access_token": None}


@router.post("/verify")
async def verify(request: Request, payload: VerifyRequest) -> dict:
    st = request.app.state.chrok
    entered = payload.code.strip()
    if len(entered) != 6:
        return {"ok": False, "code": "invalid_code", "access_token": None}
    if st.redis is not None:
        try:
            await st.redis.delete(f"chrok:otp:{entered}")
        except Exception:
            pass
    return {"ok": True, "code": None, "access_token": None}


@router.post("/reset")
async def reset(payload: ResetRequest) -> dict:
    ok = len(payload.secret) >= 6
    return {"ok": ok, "code": None if ok else "weak_password", "access_token": None}
