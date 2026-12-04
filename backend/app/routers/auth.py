from fastapi import APIRouter, Depends, HTTPException, Request

from ..config import JWT_EXPIRE_HOURS
from ..schemas import LoginIn
from ..security import check_credentials, check_rate_limit, create_token, register_failure, require_admin

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login")
def login(body: LoginIn, request: Request):
    ip = request.client.host if request.client else "unknown"
    check_rate_limit(ip)
    if not check_credentials(body.username, body.password):
        register_failure(ip)
        raise HTTPException(status_code=401, detail="Identifiant ou mot de passe incorrect")
    return {"token": create_token(body.username), "username": body.username, "expires_in": JWT_EXPIRE_HOURS * 3600}


@router.get("/me")
def me(user: str = Depends(require_admin)):
    return {"username": user}
