# PW Smoke App (`pw_smoke_app`)

> **Auto-generated from Low-Code Platform Metadata** — Variant: `default` · Revision: `v1` · Updated: `2026-12-25 02:27`

Low-code parameterized ERP entity.

## Form Sections, Subsections & Fields

### Section: Main Details

#### Subsection: General

| Field Key | Label | Type | Placeholder / Config | Symbol (Prefix/Suffix) | Required | Condition |
|---|---|---|---|---|---|---|
| `title` | Title | `text` | Enter pw smoke app title | — | Yes | `Always` |
| `qty` | Qty | `number` | Enter value… | — | No | `Always` |
| `total` | Total | `computed` | formula: `qty * 10` | — | No | `Always` |

## Workflow States & Transitions

- **Initial State:** `DRAFT`
- **States:** `DRAFT`, `SUBMITTED`, `APPROVED`, `CLOSED`

| Button Label | From | To | Allowed Roles | Actions |
|---|---|---|---|---|
| **Submit** | `DRAFT` | `SUBMITTED` | `*` | — |

## Custom Buttons & Functional Logic

No custom buttons configured yet.

## Generic API Endpoints (MCP-Ready)

- `GET /api/v1/builder/schema/pw_smoke_app?variant=default`
- `GET /api/v1/builder/records/pw_smoke_app`
- `POST /api/v1/builder/records/pw_smoke_app`
- `PUT /api/v1/builder/records/pw_smoke_app/{record_id}`
- `POST /api/v1/builder/execute/pw_smoke_app/{record_id}/{action_id}`
