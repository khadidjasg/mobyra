"""Mobyra API — gestion de boutique de smartphones."""
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import APP_NAME, CORS_ORIGINS, INSECURE_DEFAULTS, UPLOAD_DIR
from .db import client, ensure_indexes
from .routers import analytics, auth, products, sales, uploads


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        ensure_indexes()
    except Exception as exc:  # l'API démarre même si Mongo est momentanément absent
        print(f"⚠️  MongoDB indisponible : {exc}")
    if INSECURE_DEFAULTS:
        print("⚠️  JWT_SECRET / ADMIN_PASSWORD par défaut : changez-les avant la mise en ligne !")
    yield


app = FastAPI(title=f"{APP_NAME} API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs(UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

for module in (auth, products, sales, analytics, uploads):
    app.include_router(module.router)


@app.get("/api/health", tags=["system"])
def health():
    try:
        client.admin.command("ping")
        return {"status": "ok", "database": "up"}
    except Exception:
        return JSONResponse(status_code=503, content={"status": "degraded", "database": "down"})
