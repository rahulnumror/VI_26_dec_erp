# test 2 (`test_2`)

> **Auto-generated from Low-Code Platform Metadata** — Variant: `default` · Revision: `v1` · Updated: `2026-12-24 01:11`

Low-code parameterized ERP entity.

## Form Sections, Subsections & Fields

### Section: Main Details

#### Subsection: General

| Field Key | Label | Type | Placeholder / Config | Symbol (Prefix/Suffix) | Required | Condition |
|---|---|---|---|---|---|---|
| `title` | Title | `text` | Enter test 2 title | — | Yes | `Always` |
| `field_flh0_2` | Field 2 | `text` | Enter value… | — | No | `Always` |

## Workflow States & Transitions

- **Initial State:** `DRAFT`
- **States:** `DRAFT`, `SUBMITTED`, `APPROVED`, `CLOSED`

| Button Label | From | To | Allowed Roles | Actions |
|---|---|---|---|---|
| **Submit** | `DRAFT` | `SUBMITTED` | `*` | — |

## Custom Buttons & Functional Logic

No custom buttons configured yet.

## Generic API Endpoints (MCP-Ready)

- `GET /api/v1/builder/schema/test_2?variant=default`
- `GET /api/v1/builder/records/test_2`
- `POST /api/v1/builder/records/test_2`
- `PUT /api/v1/builder/records/test_2/{record_id}`
- `POST /api/v1/builder/execute/test_2/{record_id}/{action_id}`
