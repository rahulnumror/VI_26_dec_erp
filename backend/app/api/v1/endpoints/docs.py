import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel

from ....core.database import db_manager
from ....core.deps import get_current_user, require_permissions
from ....models.common import ApiResponse

router = APIRouter(
    prefix="/docs",
    tags=["Documentation & SOPs"],
    dependencies=[Depends(require_permissions("DEV_MODE_ACCESS", "DOCS_ACCESS"))],
)

# Resolve VI_22_nd_dec/docs safely relative to this file:
# backend/app/api/v1/endpoints/docs.py -> parents[5] == VI_22_nd_dec
DOCS_DIR = (Path(__file__).resolve().parents[5] / "docs").resolve()

SECTION_LABELS = {
    "master": "Master SOPs & Architecture",
    "sops": "Department SOPs",
    "technical": "Technical Documentation",
    "generated": "Auto-Generated App Specs",
}


def _safe_resolve_doc(rel_path: str) -> Path:
    if not rel_path or ".." in rel_path or rel_path.startswith(("/", "\\")):
        raise HTTPException(status_code=400, detail="Invalid documentation path.")
    candidate = (DOCS_DIR / rel_path).resolve()
    try:
        candidate.relative_to(DOCS_DIR)
    except ValueError:
        raise HTTPException(status_code=400, detail="Documentation path outside docs root.")
    if candidate.suffix.lower() != ".md" or not candidate.is_file():
        raise HTTPException(status_code=404, detail="Documentation file not found.")
    return candidate


def _extract_title_and_excerpt(content: str, fallback_name: str) -> tuple[str, str]:
    title = ""
    excerpt_lines: List[str] = []
    for raw in content.splitlines():
        line = raw.strip()
        if not line:
            if excerpt_lines:
                break
            continue
        if not title and line.startswith("# "):
            title = line[2:].strip()
            continue
        if line.startswith(("#", "---", "```", "|", "<")):
            continue
        cleaned = re.sub(r"[*_`>]", "", line).strip()
        if cleaned:
            excerpt_lines.append(cleaned)
            if len(" ".join(excerpt_lines)) > 160:
                break
    if not title:
        title = fallback_name.replace(".md", "").replace("_", " ").replace("-", " ")
    excerpt = " ".join(excerpt_lines)[:180]
    return title, excerpt


def _classify_section(rel_path: str) -> str:
    parts = Path(rel_path).parts
    if len(parts) > 1 and parts[0] == "sops":
        return "sops"
    if len(parts) > 1 and parts[0] == "technical":
        return "technical"
    if len(parts) > 1 and parts[0] == "generated":
        return "generated"
    return "master"


@router.get("", response_model=ApiResponse[Dict[str, Any]])
def list_docs():
    if not DOCS_DIR.exists():
        return ApiResponse(data={"sections": [], "documents": []})

    docs: List[Dict[str, Any]] = []
    for file_path in sorted(DOCS_DIR.rglob("*.md")):
        rel = file_path.relative_to(DOCS_DIR).as_posix()
        try:
            content = file_path.read_text(encoding="utf-8", errors="replace")
        except Exception:
            continue
        stat = file_path.stat()
        section = _classify_section(rel)
        title, excerpt = _extract_title_and_excerpt(content, file_path.name)
        docs.append({
            "id": rel,
            "path": rel,
            "filename": file_path.name,
            "title": title,
            "section": section,
            "sectionLabel": SECTION_LABELS.get(section, section.title()),
            "excerpt": excerpt,
            "wordCount": len(content.split()),
            "sizeBytes": stat.st_size,
            "updatedAt": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
        })

    # Order sections logically and put README first inside each subsection
    section_order = {"master": 0, "sops": 1, "technical": 2, "generated": 3}
    docs.sort(
        key=lambda d: (
            section_order.get(d["section"], 9),
            0 if d["filename"].lower() == "readme.md" else 1,
            d["path"].lower(),
        )
    )

    sections = [
        {
            "id": sec_id,
            "label": SECTION_LABELS[sec_id],
            "count": sum(1 for d in docs if d["section"] == sec_id),
        }
        for sec_id in ("master", "sops", "technical", "generated")
        if any(d["section"] == sec_id for d in docs)
    ]

    return ApiResponse(data={"sections": sections, "documents": docs})


@router.get("/content", response_model=ApiResponse[Dict[str, Any]])
def get_doc_content(path: str = Query(..., description="Relative markdown file path under docs/")):
    file_path = _safe_resolve_doc(path)
    content = file_path.read_text(encoding="utf-8", errors="replace")
    stat = file_path.stat()
    rel = file_path.relative_to(DOCS_DIR).as_posix()
    section = _classify_section(rel)
    title, _ = _extract_title_and_excerpt(content, file_path.name)
    return ApiResponse(
        data={
            "id": rel,
            "path": rel,
            "filename": file_path.name,
            "title": title,
            "section": section,
            "sectionLabel": SECTION_LABELS.get(section, section.title()),
            "content": content,
            "wordCount": len(content.split()),
            "sizeBytes": stat.st_size,
            "updatedAt": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
        }
    )


@router.get("/download")
def download_doc(path: str = Query(..., description="Relative markdown file path under docs/")):
    file_path = _safe_resolve_doc(path)
    raw = file_path.read_bytes()
    return Response(
        content=raw,
        media_type="text/markdown; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{file_path.name}"',
        },
    )


@router.get("/search", response_model=ApiResponse[List[Dict[str, Any]]])
def search_docs(q: str = Query(..., min_length=1)):
    query = q.strip().lower()
    if not query or not DOCS_DIR.exists():
        return ApiResponse(data=[])

    matches: List[Dict[str, Any]] = []
    for file_path in sorted(DOCS_DIR.rglob("*.md")):
        rel = file_path.relative_to(DOCS_DIR).as_posix()
        content = file_path.read_text(encoding="utf-8", errors="replace")
        low = content.lower()
        if query not in low and query not in rel.lower():
            continue
        title, _ = _extract_title_and_excerpt(content, file_path.name)
        section = _classify_section(rel)
        idx = low.find(query)
        snippet = ""
        if idx >= 0:
            start = max(0, idx - 60)
            end = min(len(content), idx + len(query) + 120)
            snippet = content[start:end].replace("\n", " ").strip()
            if start > 0:
                snippet = "…" + snippet
            if end < len(content):
                snippet = snippet + "…"
        matches.append({
            "id": rel,
            "path": rel,
            "filename": file_path.name,
            "title": title,
            "section": section,
            "sectionLabel": SECTION_LABELS.get(section, section.title()),
            "snippet": snippet,
            "hitCount": low.count(query),
        })

    matches.sort(key=lambda m: (-m["hitCount"], m["path"]))
    return ApiResponse(data=matches[:40])


# ──────────────────── Enhancement Plans & Dev Learning Log ────────────────────

_enhancements_ready = False


def _ensure_enhancements_schema() -> None:
    global _enhancements_ready
    if _enhancements_ready:
        return
    db_manager.execute_write(
        """
        CREATE TABLE IF NOT EXISTS doc_enhancement_plans (
            id VARCHAR PRIMARY KEY,
            title VARCHAR NOT NULL,
            area VARCHAR DEFAULT 'UI / UX',
            priority VARCHAR DEFAULT 'MEDIUM',
            status VARCHAR DEFAULT 'IDEA',
            description VARCHAR DEFAULT '',
            learning_notes VARCHAR DEFAULT '',
            author_name VARCHAR,
            author_role VARCHAR,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )
    cnt = int((db_manager.execute_one("SELECT COUNT(*) as c FROM doc_enhancement_plans") or {}).get("c", 0))
    if cnt == 0:
        seed_rows = [
            (
                "ENH-001",
                "PostgreSQL + Alembic Migration",
                "Backend & DB",
                "HIGH",
                "PLANNED",
                "Move from single-writer DuckDB file to PostgreSQL 16 with versioned Alembic migrations when going multi-user in production.",
                "Watch out for the 3 PRAGMA calls and DOUBLE column types documented in the Technical Architecture Guide.",
                "System Guide",
                "DEVELOPER",
            ),
            (
                "ENH-002",
                "CI/CD Pipeline & Automated Smoke Suite",
                "DevOps & QA",
                "MEDIUM",
                "IDEA",
                "Add GitHub Actions running py_compile, vite build, and Playwright erp-smoke.spec.js on every pull request.",
                "Keeping smoke tests fast (~7s) ensures every PR catches auth/401 or UI regressions before merge.",
                "System Guide",
                "DEVELOPER",
            ),
            (
                "ENH-003",
                "Interactive Flyout Sub-Menus & Accordion Sidebar",
                "UI / UX",
                "HIGH",
                "DONE",
                "Upgrade the left sidebar with module search, collapsible accordion groups, Title Case labels, soft category icons, and clickable collapsed flyout menus.",
                "Using fixed-position flyouts avoids overflow-y clipping inside scrollable nav panels while preserving space on data-heavy tables.",
                "System Guide",
                "DEVELOPER",
            ),
        ]
        for row in seed_rows:
            db_manager.execute_write(
                """
                INSERT INTO doc_enhancement_plans
                    (id, title, area, priority, status, description, learning_notes, author_name, author_role)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                list(row),
            )
    _enhancements_ready = True


class EnhancementCreate(BaseModel):
    title: str
    area: str = "UI / UX"
    priority: str = "MEDIUM"
    status: str = "IDEA"
    description: str = ""
    learning_notes: str = ""


class EnhancementUpdate(BaseModel):
    title: Optional[str] = None
    area: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None
    description: Optional[str] = None
    learning_notes: Optional[str] = None


@router.get("/enhancements", response_model=ApiResponse[List[Dict[str, Any]]])
def list_enhancements():
    _ensure_enhancements_schema()
    rows = db_manager.execute_query(
        """
        SELECT id, title, area, priority, status, description, learning_notes,
               author_name, author_role, created_at, updated_at
        FROM doc_enhancement_plans
        ORDER BY updated_at DESC, created_at DESC
        """
    )
    for r in rows:
        if r.get("created_at"):
            r["created_at"] = str(r["created_at"])
        if r.get("updated_at"):
            r["updated_at"] = str(r["updated_at"])
    return ApiResponse(data=rows)


@router.post(
    "/enhancements",
    status_code=201,
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "DOCS_ACCESS"))],
)
def create_enhancement(
    payload: EnhancementCreate,
    current_user: Dict[str, Any] = Depends(get_current_user),
):
    _ensure_enhancements_schema()
    title = (payload.title or "").strip()
    if not title:
        raise HTTPException(status_code=400, detail="Title is required")
    st = (payload.status or "IDEA").strip().upper()
    if st not in ("IDEA", "PLANNED", "IN_PROGRESS", "DONE"):
        st = "IDEA"
    pr = (payload.priority or "MEDIUM").strip().upper()
    if pr not in ("LOW", "MEDIUM", "HIGH"):
        pr = "MEDIUM"
    eid = f"ENH-{uuid.uuid4().hex[:6].upper()}"
    db_manager.execute_write(
        """
        INSERT INTO doc_enhancement_plans
            (id, title, area, priority, status, description, learning_notes, author_name, author_role)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        [
            eid,
            title,
            (payload.area or "UI / UX").strip(),
            pr,
            st,
            (payload.description or "").strip(),
            (payload.learning_notes or "").strip(),
            current_user.get("name") or current_user.get("email") or "Developer",
            current_user.get("role") or "DEVELOPER",
        ],
    )
    rec = db_manager.execute_one("SELECT * FROM doc_enhancement_plans WHERE id = ?", [eid])
    if rec:
        rec["created_at"] = str(rec.get("created_at") or "")
        rec["updated_at"] = str(rec.get("updated_at") or "")
    return ApiResponse(data=rec, message="Enhancement plan created")


@router.patch(
    "/enhancements/{plan_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "DOCS_ACCESS"))],
)
def update_enhancement(plan_id: str, payload: EnhancementUpdate):
    _ensure_enhancements_schema()
    existing = db_manager.execute_one("SELECT * FROM doc_enhancement_plans WHERE id = ?", [plan_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Enhancement plan not found")
    updates = payload.model_dump(exclude_unset=True)
    merged = {**existing, **{k: v for k, v in updates.items() if v is not None}}
    st = str(merged.get("status") or "IDEA").upper()
    if st not in ("IDEA", "PLANNED", "IN_PROGRESS", "DONE"):
        st = "IDEA"
    pr = str(merged.get("priority") or "MEDIUM").upper()
    if pr not in ("LOW", "MEDIUM", "HIGH"):
        pr = "MEDIUM"
    db_manager.execute_write(
        """
        UPDATE doc_enhancement_plans
        SET title = ?, area = ?, priority = ?, status = ?, description = ?, learning_notes = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
        """,
        [
            str(merged.get("title") or "").strip(),
            str(merged.get("area") or "UI / UX").strip(),
            pr,
            st,
            str(merged.get("description") or "").strip(),
            str(merged.get("learning_notes") or "").strip(),
            plan_id,
        ],
    )
    rec = db_manager.execute_one("SELECT * FROM doc_enhancement_plans WHERE id = ?", [plan_id])
    if rec:
        rec["created_at"] = str(rec.get("created_at") or "")
        rec["updated_at"] = str(rec.get("updated_at") or "")
    return ApiResponse(data=rec, message="Enhancement plan updated")


@router.delete(
    "/enhancements/{plan_id}",
    response_model=ApiResponse[Dict[str, Any]],
    dependencies=[Depends(require_permissions("LOW_CODE_EDIT", "DOCS_ACCESS"))],
)
def delete_enhancement(plan_id: str):
    _ensure_enhancements_schema()
    existing = db_manager.execute_one("SELECT id FROM doc_enhancement_plans WHERE id = ?", [plan_id])
    if not existing:
        raise HTTPException(status_code=404, detail="Enhancement plan not found")
    db_manager.execute_write("DELETE FROM doc_enhancement_plans WHERE id = ?", [plan_id])
    return ApiResponse(data={"deleted": True, "id": plan_id}, message="Enhancement plan deleted")
