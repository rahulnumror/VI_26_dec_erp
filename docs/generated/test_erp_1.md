# Test-ERP-1 (`test_erp_1`)

> **Auto-generated from Low-Code Platform Metadata** — Variant: `default` · Revision: `v1` · Updated: `2026-12-25 02:27`

Low-code parameterized ERP entity.

## Form Sections, Subsections & Fields

### Section: Main Details

#### Subsection: General

| Field Key | Label | Type | Placeholder / Config | Symbol (Prefix/Suffix) | Required | Condition |
|---|---|---|---|---|---|---|
| `title` | Title | `text` | Enter test-erp-1 title | — | Yes | `Always` |

## Workflow States & Transitions

- **Initial State:** `DRAFT`
- **States:** `DRAFT`, `SUBMITTED`, `APPROVED`, `CLOSED`

| Button Label | From | To | Allowed Roles | Actions |
|---|---|---|---|---|
| **Submit** | `DRAFT` | `SUBMITTED` | `*` | — |

## Custom Buttons & Functional Logic

No custom buttons configured yet.

## Generic API Endpoints (MCP-Ready)

- `GET /api/v1/builder/schema/test_erp_1?variant=default`
- `GET /api/v1/builder/records/test_erp_1`
- `POST /api/v1/builder/records/test_erp_1`
- `PUT /api/v1/builder/records/test_erp_1/{record_id}`
- `POST /api/v1/builder/execute/test_erp_1/{record_id}/{action_id}`
