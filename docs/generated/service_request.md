# Service Requests (`service_request`)

> **Auto-generated from Low-Code Platform Metadata** — Variant: `default` · Revision: `v1` · Updated: `2026-12-25 02:26`

Sample low-code app built 100% from JSON metadata (sections, placeholders, symbols, buttons, workflow).

## Form Sections, Subsections & Fields

### Section: Request Details
*Core customer & priority information*

#### Subsection: Overview

| Field Key | Label | Type | Placeholder / Config | Symbol (Prefix/Suffix) | Required | Condition |
|---|---|---|---|---|---|---|
| `subject` | Subject | `text` | e.g. Container seal mismatch | — | Yes | `Always` |
| `priority` | Priority | `select` | Choose priority | — | Yes | `Always` |
| `due_date` | Target Date | `date` | YYYY-MM-DD | — | No | `Always` |

### Section: Financial Impact
*Parameterized symbols & conditional fields*

#### Subsection: Estimate

| Field Key | Label | Type | Placeholder / Config | Symbol (Prefix/Suffix) | Required | Condition |
|---|---|---|---|---|---|---|
| `estimated_cost` | Estimated Cost | `currency` | 0.00 | $ / USD | No | `Always` |
| `discount_pct` | Tolerance / Margin | `number` | 0 | % | No | `Always` |
| `escalation_note` | Urgent Escalation Note | `textarea` | Explain urgency for director sign-off… | — | No | `{"field": "priority", "op": "eq", "value": "URGENT"}` |

## Workflow States & Transitions

- **Initial State:** `DRAFT`
- **States:** `DRAFT`, `IN_REVIEW`, `APPROVED`, `RESOLVED`, `REJECTED`

| Button Label | From | To | Allowed Roles | Actions |
|---|---|---|---|---|
| **Submit for Review** | `DRAFT` | `IN_REVIEW` | `*` | show_message |
| **Approve** | `IN_REVIEW` | `APPROVED` | `ADMIN, CFO, HR` | show_message |
| **Mark Resolved** | `APPROVED` | `RESOLVED` | `*` | show_message |
| **Reject** | `IN_REVIEW` | `REJECTED` | `ADMIN, CFO` | show_message |

## Custom Buttons & Functional Logic

| Button | Placement | Allowed Roles | Condition | Logic Steps |
|---|---|---|---|---|
| **Escalate to Urgent** | `row` | `*` | `{"field": "priority", "op": "neq", "value": "URGENT"}` | `set_field`, `set_status`, `show_message` |
| **+$100 Fee** | `row` | `ADMIN, CFO` | `Always` | `increment_field`, `show_message` |

## Generic API Endpoints (MCP-Ready)

- `GET /api/v1/builder/schema/service_request?variant=default`
- `GET /api/v1/builder/records/service_request`
- `POST /api/v1/builder/records/service_request`
- `PUT /api/v1/builder/records/service_request/{record_id}`
- `POST /api/v1/builder/execute/service_request/{record_id}/{action_id}`
