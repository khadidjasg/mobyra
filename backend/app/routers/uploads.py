import os
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from ..config import MAX_UPLOAD_MB, S3_BUCKET, S3_REGION, UPLOAD_DIR
from ..security import require_admin

router = APIRouter(prefix="/api/upload", tags=["upload"])

TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def looks_like_image(data: bytes) -> bool:
    return data[:3] == b"\xff\xd8\xff" or data[:8] == b"\x89PNG\r\n\x1a\n" or (data[:4] == b"RIFF" and data[8:12] == b"WEBP")


@router.post("")
async def upload_image(file: UploadFile = File(...), user: str = Depends(require_admin)):
    ext = TYPES.get(file.content_type)
    if not ext:
        raise HTTPException(status_code=400, detail="Format non supporté (JPG, PNG ou WEBP)")
    data = await file.read()
    if len(data) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"Image trop lourde (max {MAX_UPLOAD_MB} Mo)")
    if not looks_like_image(data):
        raise HTTPException(status_code=400, detail="Le fichier n'est pas une image valide")

    name = f"{uuid.uuid4().hex}.{ext}"
    if S3_BUCKET:
        import boto3  # stockage S3 si S3_BUCKET est défini

        boto3.client("s3", region_name=S3_REGION).put_object(
            Bucket=S3_BUCKET, Key=f"uploads/{name}", Body=data, ContentType=file.content_type
        )
        url = f"https://{S3_BUCKET}.s3.{S3_REGION}.amazonaws.com/uploads/{name}"
    else:
        os.makedirs(UPLOAD_DIR, exist_ok=True)
        with open(os.path.join(UPLOAD_DIR, name), "wb") as f:
            f.write(data)
        url = f"/uploads/{name}"
    return {"url": url, "filename": name}
