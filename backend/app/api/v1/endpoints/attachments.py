import os
import re
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from ....core.database import db_manager
from ....core.deps import get_current_user, is_super_admin_user
from ....models.common import ApiResponse

router = APIRouter(prefix="/attachments", tags=["Attachments & Documents"])

ATTACH_DIR = (Path(__file__).resolve().parents[4] / "uploads" / "attachments").resolve()
ATTACH_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_EXTS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".csv", ".xlsx", ".xls", ".doc", ".docx", ".txt"}
MAX_BYTES = 10 * 1024 * 1024  # 10 MB
VALID_ENTITY_RE = re.compile(r"^[a-zA-Z0-9_-]{2,40}$")


def _ensure_attachments_table():
    db_manager.execute_write("""
        CREATE TABLE IF NOT EXISTS attachments (
            id VARCHAR PRIMARY KEY,
            entity_type VARCHAR NOT NULL,
            entity_id VARCHAR NOT NULL,
            filename VARCHAR NOT NULL,
            stored_name VARCHAR NOT NULL,
            content_type VARCHAR,
            size_bytes INTEGER DEFAULT 0,
            uploaded_by VARCHAR,
            created_at VARCHAR
        )
    """)


_ensure_attachments_table()


@router.get("", response_model=ApiResponse[List[Dict[str, Any]]])
def list_attachments(
    entity_type: str = Query(...),
    entity_id: str = Query(...),
):
    _ensure_attachments_table()
    rows = db_manager.execute_query(
        """
        SELECT id, entity_type, entity_id, filename, content_type, size_bytes, uploaded_by, created_at
        FROM attachments
        WHERE entity_type = ? AND entity_id = ?
        ORDER BY created_at DESC
        """,
        [entity_type, entity_id],
    )
    return ApiResponse(data=rows)


@router.post("", response_model=ApiResponse[Dict[str, Any]], status_code=201)
async def upload_attachment(
    entity_type: str = Form(...),
    entity_id: str = Form(...),
    file: UploadFile = File(...),
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    _ensure_attachments_table()
    if not VALID_ENTITY_RE.match(entity_type) or not VALID_ENTITY_RE.match(entity_id):
        raise HTTPException(status_code=400, detail="Invalid entity_type or entity_id.")

    orig_name = os.path.basename(file.filename or "file").strip() or "file"
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTS))}",
        )

    content = await file.read()
    if len(content) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 10 MB upload limit.")
    if len(content) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    att_id = f"ATT-{uuid.uuid4().hex[:8].upper()}"
    stored_name = f"{att_id}{ext}"
    dest = (ATTACH_DIR / stored_name).resolve()
    try:
        dest.relative_to(ATTACH_DIR)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid storage path.")

    dest.write_bytes(content)
    uploaded_by = current_user.get("name") or current_user.get("email") or "User"
    now = datetime.now().isoformat()

    db_manager.execute_write(
        """
        INSERT INTO attachments (id, entity_type, entity_id, filename, stored_name, content_type, size_bytes, uploaded_by, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [att_id, entity_type, entity_id, orig_name, stored_name, file.content_type or "application/octet-stream", len(content), uploaded_by, now],
    )
    row = db_manager.execute_one(
        "SELECT id, entity_type, entity_id, filename, content_type, size_bytes, uploaded_by, created_at FROM attachments WHERE id = ?",
        [att_id],
    )
    return ApiResponse(data=row, message="File uploaded successfully")


@router.get("/{att_id}/download")
def download_attachment(att_id: str):
    _ensure_attachments_table()
    row = db_manager.execute_one("SELECT * FROM attachments WHERE id = ?", [att_id])
    if not row:
        raise HTTPException(status_code=404, detail="Attachment not found")
    path = (ATTACH_DIR / row["stored_name"]).resolve()
    try:
        path.relative_to(ATTACH_DIR)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid attachment path")
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Stored file missing on disk")
    return FileResponse(
        path=str(path),
        filename=row["filename"],
        media_type=row.get("content_type") or "application/octet-stream",
    )


@router.delete("/{att_id}", response_model=ApiResponse[Dict[str, Any]])
def delete_attachment(att_id: str, current_user: Dict[str, Any] = Depends(get_current_user)):
    _ensure_attachments_table()
    row = db_manager.execute_one("SELECT * FROM attachments WHERE id = ?", [att_id])
    if not row:
        raise HTTPException(status_code=404, detail="Attachment not found")

    is_admin = is_super_admin_user(current_user.get("role", ""), current_user.get("secondary_roles"))
    uploader = str(row.get("uploaded_by") or "")
    if not is_admin and uploader not in {current_user.get("name"), current_user.get("email")}:
        raise HTTPException(status_code=403, detail="Only the uploader or an Admin can delete this attachment.")

    path = (ATTACH_DIR / row["stored_name"]).resolve()
    try:
        path.relative_to(ATTACH_DIR)
        if path.is_file():
            path.unlink()
    except Exception:
        pass
    db_manager.execute_write("DELETE FROM attachments WHERE id = ?", [att_id])
    return ApiResponse(data={"id": att_id}, message="Attachment deleted")
