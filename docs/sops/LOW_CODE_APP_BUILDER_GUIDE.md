# Low-Code App Builder — Complete User & Customization Guide

> **Document Type:** Standard Operating Procedure (SOP) & Hands-On Reference
> **Applies To:** `ADMIN`, `IV_ADMIN`, `DEVELOPER` (and any role granted `DEV_MODE_ACCESS` / `LOW_CODE_EDIT` / `DOCS_ACCESS`)
> **Access Path:** Top Navbar → **`Dev`** pill → **Toggle Developer Mode ON** → **Low-Code Builder** (or press `⌘K` → *Low-Code App Builder*)
> **Engine Guarantees:** 100% metadata-driven · Zero `eval()` / arbitrary code execution · Immutable revision history & rollback · Automatic doc sync to `docs/generated/{entity_key}.md` and `docs/CHANGELOG_UI.md`

---

## 1. Overview & Architecture

The **Low-Code App Builder** lets you build, customize, version, and document complete ERP micro-applications directly from the browser — **without writing React, Python, or SQL**.

It is the single unified home for all customization in the platform:

| Customization Need | Where to Do It |
|---|---|
| Company name, logo, stamp, signature, **all 7 color themes & custom hex color** | **Settings Studio → Company & Branding** |
| Currency list, base currency, live FX rates & auto-sync | **Settings Studio → Currencies & FX** |
| PDF header/footer toggles, logo/stamp/signature/bank/terms visibility | **Settings Studio → PDF Templates & Terms** |
| Document numbering prefixes (`PI`, `PO`, `SO`, `INV`, etc.) & fiscal year | **Settings Studio → Numbering & Fiscal Year** |
| Turning entire ERP modules ON/OFF (blocks **both UI and backend APIs**) & renaming page headings | **Settings Studio → Modules & Labels** |
| **Custom apps, sections, subsections, fields, placeholders, symbols, live ERP lookups, computed formulas, workflows, custom buttons, variants, revisions & bundles** | **Dev → Low-Code Builder** |
| **Tax/GST/VAT profiles, core entity custom fields (8 built-in ERP tables), approval thresholds & simulator** | **Dev → Low-Code Builder → Core Rules & Taxes** |

```mermaid
flowchart LR
  A["1. Enable Dev Mode"] --> B["2. Create App or Pick App + Variant"]
  B --> C["3. Design Sections, Subsections & Fields"]
  C --> D["4. Configure Workflow States & Transitions"]
  D --> E["5. Add Custom Buttons & Safe Logic Steps"]
  E --> F["6. Save & Auto-Sync Docs"]
  F --> G["7. Preview, Publish to Sidebar & Run Live"]
```

> [!IMPORTANT]
> **What Low-Code Builder customizes today (honest scope):**
> - The **Form & Fields Builder**, **Workflow Designer**, **Buttons & Logic**, **Variants**, and **Preview & Publish** operate on **custom metadata-driven apps** stored in `meta_records` (such as the seeded `service_request` app or any new app you create).
> - To extend the **8 built-in core ERP entities** (`sales_order`, `purchase_order`, `invoice`, `proforma_invoice`, `product`, `partner`, `employee`, `asset`), use the **`Core Rules & Taxes → Core Custom Fields`** tab inside the same Low-Code Builder.

---

## 2. Accessing Dev Mode & Permissions

### 2.1 Roles & Permission Codes

All three permissions live inside the **`DEVELOPER_TOOLS`** module in **User Management → Roles & Permissions**:

| Permission Code | Grants Access To | Included By Default In |
|---|---|---|
| `DEV_MODE_ACCESS` | Seeing the **`Dev`** pill in the Navbar & toggling Developer Mode | `ADMIN`, `IV_ADMIN`, `DEVELOPER` |
| `LOW_CODE_EDIT` | Creating/editing/deleting apps, variants, layouts, workflows, buttons, rollbacks & importing bundles | `ADMIN`, `IV_ADMIN`, `DEVELOPER` |
| `DOCS_ACCESS` | Opening the **Docs & SOP Center** and calling `/api/v1/docs*` APIs | `ADMIN`, `IV_ADMIN`, `DEVELOPER` |

- Regular business roles (e.g., `SALES`, `EMPLOYEE`, `HR`, `ACCOUNTANT`) **do not see** the `Dev` pill, `Low-Code Builder`, or `Docs & SOPs`, and receive **`403 Forbidden`** if they call `/api/v1/docs*` or `/api/v1/builder/*` metadata endpoints directly.
- To give any existing user Dev Mode access from the UI:
  1. Log in as `ADMIN` or `IV_ADMIN`.
  2. Open **User Management → Roles** and either assign the **`DEVELOPER`** role (or secondary role `DEVELOPER`) to the user, **or** grant `DEV_MODE_ACCESS`, `LOW_CODE_EDIT`, and `DOCS_ACCESS` to their custom role.

### 2.2 Built-In Dev Login (Development Only)

In development mode (`ENV=development`), a ready-made developer account is seeded:
- **Email:** `dev@soilexlifescience.com`
- **Role:** `DEVELOPER` (Department: *Platform & Engineering*)
- **Default Landing Screen:** Low-Code App Builder

### 2.3 Turning Dev Mode ON / OFF

1. Click **`Dev`** in the top-right Navbar.
2. Toggle the **Developer Mode** switch **ON** (saved in browser `localStorage`; defaults **OFF** so the ERP looks clean and uncluttered for day-to-day business).
3. When ON:
   - A subtle violet **`Dev Mode`** badge appears next to the page title.
   - A compact **`Dev Mode`** card appears in the Sidebar footer with **`Low-Code Builder`** and **`Docs & SOPs`**.
   - You can also jump straight from the **`Dev`** dropdown menu at any time.

---

## 3. Header Controls (App Picker, Variants, New App, Auto-Docs)

At the top of **Low-Code Builder**, five global controls govern everything across all tabs:

| Control | Purpose | Example |
|---|---|---|
| **App Dropdown** (`entity_key`) | Selects which low-code app you are viewing or editing | `Service Requests (service_request)` |
| **Variant Dropdown** (`variant_key`) | Selects which UI/workflow variant of that app to edit or run | `default`, `executive`, `operations` |
| **`+ New App`** | Creates a brand-new custom ERP app with a blank starter section, default workflow, revision `v1`, and auto-generated doc file | `Quality Incidents (quality_incidents)` |
| **`+ New Variant`** | Creates a role-specific ERP variant (falls back to `default` layout/workflow until customized) | `Regional Sales View (regional_sales)` |
| **`View Auto-Docs`** | Opens **Docs & SOP Center** so you can immediately read the auto-generated `docs/generated/{entity_key}.md` spec & `docs/CHANGELOG_UI.md` | — |

### Naming Rules for Keys
- **`entity_key`**, **`variant_key`**, and **`field.key`** must match `^[a-z][a-z0-9_]{1,40}$`:
  - Lowercase letters, numbers, and underscores only.
  - Must start with a letter (`a–z`).
  - Length: 2 to 41 characters.
  - The UI automatically slugifies labels as you type (e.g. `"Export Quote Calc"` → `export_quote_calc`).

> [!TIP]
> **Safe Deletion:** Deleting a custom entity removes it from `meta_entities` so it disappears from the dropdown, **without dropping your saved `meta_records` rows**.

---

## 4. Tab 1 — Preview & Publish (Testing, Publishing & Operating Your App)

The **Preview & Publish** tab executes the currently selected app & variant live from DuckDB metadata and includes the inline **Sidebar Publish** controls (`Show in Sidebar`, `Allowed Roles`, `Sidebar Group`, and **`Save Publish`**) so authorized users can launch the app directly from the main navigation sidebar as a standalone workspace.

### What It Shows
- **Schema Version Pill:** Displays `Layout v{n} · Workflow v{m}` so you always know which revision is live.
- **Records Table:** Automatically renders `ID`, `Status`, up to the first **5 fields** in your layout (resolving `relation` IDs to human labels and formatting `prefix` / `suffix` symbols and live `computed` formulas), and the **Workflow & Custom Buttons** column.
- **Action Buttons per Row:**
  - **Workflow Transition Buttons:** Only shown when the transition's `from` matches the record's `status`, the user's role matches `allowed_roles`, and `condition` evaluates true.
  - **Custom Logic Buttons:** Only shown when the user's role matches `allowed_roles` and `condition` evaluates true. Clicking a button with a `confirm_message` prompts the user before running.
  - **Edit** (`✎`) & **Delete** (`🗑`) icons.

### Creating & Editing a Record
1. Click **`+ New Record`** (or the Edit icon on an existing row).
2. The modal dynamically renders:
   - Collapsible **Sections** (with title & subtitle)
   - **Subsections** inside each section
   - **1-column (half width)** or **2-column (full width)** responsive grid
   - **Placeholders**, **Prefix symbols** (`$`, `£`, `#`), **Suffix symbols** (`%`, `MT`, `USD`)
   - Live **`relation` lookup dropdowns** loaded from real ERP DuckDB tables
   - Live read-only **`fx` computed formulas** recalculating on every keystroke
   - **Conditional fields** appearing/disappearing immediately based on `visible_if` rules
3. Required-field validation runs automatically for all **currently visible** non-computed fields (hidden conditional fields are skipped!).
4. When saved, the backend **re-evaluates all `computed` formulas authoritatively** via AST before storing the record in `meta_records`.

---

## 5. Tab 2 — Form & Fields Builder (Every Option Explained)

Structure hierarchy: **App (`entity_key`) → Sections → Subsections → Fields**.

### 5.1 Section Options
| Option | Description | Example |
|---|---|---|
| **Section Title** | Required heading displayed at the top of the card | `Financial Impact` |
| **Subtitle** | Optional helper text shown beneath the title | `Pricing, margin & director approval details` |
| **Collapsible** | When checked, users can click the section header to collapse/expand it | `true` for optional/secondary sections |
| **Move Up / Down** | Reorders sections visually (`↑` / `↓`) | Move *Totals* below *Line Items* |
| **`+ Subsection`** | Adds a grouped sub-block inside the section | `Taxes & Fees` |
| **Delete Section** | Removes section from the layout (records remain untouched) | — |

### 5.2 Subsection Options
- **Subsection Title:** Small uppercase label separating groups of related fields (e.g., `Overview`, `Buyer & Product`, `Estimate`).
- **`+ Add Field`:** Appends a new field inside the subsection.
- **Remove Subsection:** Deletes the subsection from the layout.

### 5.3 Field Options (Complete Reference)
| Option | Purpose | Example |
|---|---|---|
| **Field Key** | Unique lowercase identifier inside the app (used in formulas, `visible_if` rules, and API JSON) | `unit_price` |
| **Label** | Human-readable label shown above the input & table column | `Unit Price` |
| **Type** | One of the **9 supported field types** (see table below) | `currency` |
| **Placeholder** | Hint text inside the input (for `checkbox`, used as the inline label) | `0.00` or `e.g. Container seal mismatch` |
| **Prefix Symbol** | Fixed visual badge rendered on the **left** inside the input and before table values | `$`, `£`, `€`, `₹`, `#` |
| **Suffix Symbol** | Fixed visual badge rendered on the **right** inside the input and after table values | `USD`, `MT`, `KG`, `%`, `Days` |
| **Required** | Blocks saving if empty (only checked when the field is visible; ignored for `computed`) | `Checked` |
| **Span** | `Half width (1 col)` or `Full width (2 cols)` inside the 2-column grid | `2` for notes/subjects/net totals |
| **Options** *(for `select`)* | Comma-separated dropdown choices | `LOW, MEDIUM, HIGH, URGENT` |
| **Lookup Source** *(for `relation`)* | Live ERP table to pull dropdown records from (9 allow-listed sources) | `Buyers (Partners)` |
| **Formula (`fx`)** *(for `computed`)* | Safe arithmetic expression referencing other field keys | `round(qty * unit_price, 2)` |
| **Visible If** | Optional conditional visibility rule (`field`, `operator`, `value`) | `priority equals URGENT` |
| **Move Up / Down / Delete** | Reorders or removes the field within the subsection | — |

### 5.4 All 9 Supported Field Types
| Type | UI Control | Storage Format | Best Used For |
|---|---|---|---|
| `text` | Single-line input | String | Titles, subjects, batch codes, references |
| `textarea` | Multi-line text area (3 rows) | String | Escalation notes, inspection remarks, descriptions |
| `number` | Numeric input (`step="any"`) | Number | Quantities (`MT`), percentages (`%`), counts |
| `currency` | Decimal numeric input (`step="0.01"`) | Number | Prices, fees, budgets (pair with `prefix: "$"` & `suffix: "USD"`) |
| `date` | Native date picker (`YYYY-MM-DD`) | String | Target dates, inspection dates, deadlines |
| `select` | Dropdown populated from comma-separated `options` | String | Priorities, categories, reasons, statuses |
| `checkbox` | Boolean toggle checkbox | Boolean | Flags like `requires_lab_test`, `rush_order` |
| `relation` | Live dropdown queried from DuckDB ERP tables | Record `id` (resolved to `label` in table) | Picking real Buyers, Suppliers, Products, Employees, SOs, POs |
| `computed` | Read-only `fx` auto-calculated field | Computed float (2 decimals) | Subtotals, discounts, margins, totals, net payable |

### 5.5 All 9 Live ERP Lookup Sources (`relation` Type)
| Source Key | ERP Table | Option Label Shown | Extra Meta Shown |
|---|---|---|---|
| `buyer` | `partners` (`type='BUYER'`) | `name` | `country` |
| `supplier` | `partners` (`type='SUPPLIER'`) | `name` | `country` |
| `broker` | `partners` (`type='BROKER'`) | `name` | `country` |
| `product` | `products` | `name` | `category · grade` |
| `employee` | `employees` | `full_name` | `employee_code · department` |
| `sales_order` | `sales_orders` | `so_number` | `customer_name` |
| `purchase_order` | `purchase_orders` | `po_number` | `supplier_name` |
| `proforma_invoice` | `proforma_invoices` | `pi_no` | `buyer_name` |
| `warehouse_item` | `warehouse_inventory` | `item_name` | `warehouse_name · stock_mt MT` |

> [!TIP]
> You can also query any lookup directly via API: `GET /api/v1/builder/lookups/buyer?q=euro&limit=20`. Unknown lookup keys return `404`.

### 5.6 Safe Computed Formulas (`computed` Type — Zero `eval()`)
Formulas are evaluated **twice** (2 passes), so one computed field can safely reference another!
- **Allowed Operators:** `+`, `-`, `*`, `/`, `%`, parentheses `( )`, unary `+` / `-`
  *(Division or modulo by `0` safely returns `0`.)*
- **Allowed Functions:** `round(x, decimals)`, `min(a, b, ...)`, `max(a, b, ...)`, `abs(x)`
- **Field References:** Use exact lowercase `field_key` names (missing/empty fields default to `0`).
- **Blocked (rejected with HTTP `400` on save):** arbitrary Python (`__import__`), attribute access (`a.b`), indexing (`a[0]`), lambdas, strings, keyword args.

**Example Chained Formulas:**
```text
subtotal     = qty * unit_price
discount_amt = round(subtotal * (discount_pct / 100), 2)
net_total    = round(subtotal - discount_amt + freight_fee, 2)
capped_fee   = min(max(freight_fee, 50), 2500)
```

### 5.7 Conditional Visibility Operators (`visible_if`)
Every field, transition, and custom button uses the same declarative condition engine:

| Operator | Label | Meaning | Example |
|---|---|---|---|
| `eq` | equals (`=`) | Exact string match | `priority eq URGENT` |
| `neq` | not equals (`≠`) | Does not match | `priority neq URGENT` |
| `gt` | greater than (`>`) | Numeric comparison | `net_total gt 1000` |
| `gte` | `≥` | Numeric ≥ | `qty gte 20` |
| `lt` | less than (`<`) | Numeric < | `discount_pct lt 5` |
| `lte` | `≤` | Numeric ≤ | `discount_pct lte 15` |
| `contains` | contains | Case-insensitive substring | `subject contains seal` |
| `empty` | is empty | Blank / null / undefined | `escalation_note empty` |
| `not_empty` | is not empty | Has a non-blank value | `buyer_ref not_empty` |

### 5.8 Saving & Auto-Syncing Docs
1. Enter a short **Change Reason** (e.g. `"Added buyer lookup and net_total formula"`).
2. Click **`Save & Sync Docs`**.
3. The backend automatically:
   - Validates unique lowercase keys, field types, `lookup_source`, and formula AST safety.
   - Records an immutable snapshot in `meta_revisions` (`v1`, `v2`, `v3`, …).
   - Regenerates `docs/generated/{entity_key}.md`.
   - Appends a timestamped entry to `docs/CHANGELOG_UI.md`.

---

## 6. Tab 3 — Workflow Designer

Defines the complete lifecycle state machine for the active app & variant:

1. **Initial State:** State assigned automatically to every new record created via `POST /api/v1/builder/records/{entity_key}` (default: `DRAFT`).
2. **Workflow States:** Add uppercase states (e.g., `DRAFT`, `IN_REVIEW`, `DIRECTOR_SIGN_OFF`, `APPROVED`, `RESOLVED`, `REJECTED`). Click `×` to remove unused states (at least 1 state required).
3. **Transitions (Workflow Buttons):** Each transition renders as a colored button in Preview & Publish (and in the published standalone app) whenever a record is in its `From State`:
   - **Button Label:** e.g., `Submit for Review`, `Approve`, `Reject`
   - **From State → To State:** Source and target state names
   - **Allowed Roles:** Comma-separated role keys (`ADMIN, CFO, HR`) or `*` for everyone
   - **Button Color:** Pick from 7 preset hex swatches
   - *(API / JSON also supports optional `condition` and `on_enter` step pipelines.)*
4. Enter a **Change Reason** and click **`Save Workflow & Sync Docs`**.

> [!IMPORTANT]
> The backend strictly validates every transition click: it rejects clicks if the record is not in `from`, if the user's role is not in `allowed_roles` (`403`), or if `condition` is not met (`400`).

---

## 7. Tab 4 — Buttons & Logic (Safe Step Pipelines — Zero `eval()`)

Custom buttons execute **ordered pipelines of allow-listed steps** directly on the backend (and automatically recalculate any `computed` fields afterward!).

### Button Settings
| Setting | Purpose | Example |
|---|---|---|
| **Button Label** | Text shown on the row button | `Apply $100 Rush Fee` |
| **Allowed Roles** | Role keys allowed to see & run this button (`*` = all) | `ADMIN, CFO` |
| **Confirmation Prompt** | Optional browser confirm dialog before executing | `Add $100 rush surcharge and escalate?` |
| **Button Color** | Button badge color | `#7c3aed` |
| **Condition** *(optional)* | Show/allow button only when condition matches (supports `status` or any field key) | `priority neq URGENT` |

### All 7 Allow-Listed Logic Steps
| Step Type | Parameters | What It Does |
|---|---|---|
| `set_field` | `field`, `value` | Sets a field on the record to a literal value |
| `increment_field` | `field`, `by` | Adds a numeric delta (positive or negative) to a number/currency field, rounded to 2 decimals |
| `set_status` | `status` | Sets the record's workflow status (uppercased) |
| `transition_workflow` | `to_state` | Alias for transitioning workflow status to `to_state` |
| `show_message` | `text` | Appends a success toast notification returned to the user |
| `create_task` | `title` | Creates a real `TODO` follow-up task in `workspace_tasks` |
| `log_event` | `text` | Writes an explicit `LOW_CODE` audit record to `admin_access_logs` |

**Example Multi-Step Pipeline — "Escalate & Flag High Value":**
1. `increment_field` → `field: "freight_fee"`, `by: 100`
2. `set_field` → `field: "priority"`, `value: "URGENT"`
3. `set_status` → `status: "IN_REVIEW"`
4. `create_task` → `title: "Director sign-off needed on escalated quote"`
5. `log_event` → `text: "ESCALATED_RUSH_FEE"`
6. `show_message` → `text: "Added $100 rush fee, escalated to URGENT, and notified directors."`

---

## 8. Tab 5 — Core Rules & Taxes (Unified Platform Rules)

This single tab replaces the old duplicate *No-Code Studio* tab from Settings Studio and manages customization for your **8 built-in core ERP modules**:

1. **Tax / GST / VAT Engine:** Create/delete tax profiles (rate %, region, type, withholding flag) and test tax-inclusive vs. tax-exclusive calculations live.
2. **Core Custom Fields:** Add extra fields (`text`, `number`, `currency`, `date`, `select`, `checkbox`) to `sales_order`, `purchase_order`, `invoice`, `proforma_invoice`, `product`, `partner`, `employee`, or `asset`. *(Currently rendered inside `SODetailDrawer` & `PODetailDrawer`.)*
3. **Approval Rules:** Define amount-threshold rules (`entity_type`, `min_amount`, `currency`, `approver_role`, `escalation_role`) and test scenarios inside the **Rule Simulator**.

---

## 9. Tab 6 — Revisions, Rollback & Bundle Export/Import

### 9.1 Immutable Revision History
Every save to an entity, layout, workflow, button, or bundle appends a row to `meta_revisions` capturing:
- `Version` (`v1`, `v2`, …)
- `Scope` (`entity`, `layout`, `workflow`, `action`, `bundle`)
- `Variant` (`default`, `executive`, etc.)
- `Author` (authenticated user email)
- `Reason` (your change note)
- `Timestamp`

### 9.2 One-Click Rollback
- Available for every `layout` and `workflow` revision.
- Click **`Rollback`** → confirms → restores the selected snapshot immediately, **preserves all user records in `meta_records`**, and re-syncs `docs/generated/{entity_key}.md` + `docs/CHANGELOG_UI.md`.

### 9.3 Staging → Production Promotion (JSON Bundles)
- **`Export JSON Bundle`** (`GET /api/v1/builder/export-bundle`): Downloads a single `.json` snapshot containing all `entities`, `variants`, `layouts`, `workflows`, and `actions`. Commit it to Git or share it between environments.
- **`Import JSON Bundle`** (`POST /api/v1/builder/import-bundle`): Upload any exported `.json` bundle. Performs an **idempotent, additive upsert** (re-validating all layouts, formulas, and action steps), logs a `bundle` revision, and re-syncs all affected `docs/generated/*.md` files.

---

## 10. Complete Worked Example: Building an "Export Quote Request" App from Scratch

Follow these exact steps to build a real production workflow in ~5 minutes:

1. **Enable Dev Mode:** Click **`Dev`** (top-right) → toggle **Developer Mode ON** → click **Low-Code Builder**.
2. **Create the App:** Click **`+ New App`**:
   - **Label:** `Export Quote Requests`
   - **Entity Key:** `export_quote_requests` *(auto-generated)*
   - **Description:** `Track buyer RFQs, live pricing, discounts, and director approval.`
   - Click **`Create & Auto-Document`**.
3. **Design the Form** (**Form & Fields Builder** tab):
   - Rename Section 1 to **`Buyer & Commodity`**, Subsection **`Header`**, add:
     - `buyer_ref` | Label: `Buyer` | Type: **`relation`** | Lookup: **`Buyers (Partners)`** | Required: `Yes` | Span: `1`
     - `product_ref` | Label: `Product` | Type: **`relation`** | Lookup: **`Products & Commodities`** | Required: `Yes` | Span: `1`
     - `priority` | Label: `Priority` | Type: **`select`** | Options: `STANDARD, HIGH, URGENT` | Required: `Yes` | Span: `1`
     - `quote_valid_until` | Label: `Valid Until` | Type: **`date`** | Span: `1`
   - Click **`+ Section`**, name it **`Pricing & Totals`** (Subtitle: `Live auto-calculated quote math`, Collapsible: `Off`), add:
     - `qty` | Label: `Quantity` | Type: **`number`** | Placeholder: `20` | Suffix: **`MT`** | Required: `Yes` | Span: `1`
     - `unit_price` | Label: `Unit Price` | Type: **`currency`** | Placeholder: `0.00` | Prefix: **`$`** | Suffix: **`USD`** | Required: `Yes` | Span: `1`
     - `discount_pct` | Label: `Discount` | Type: **`number`** | Placeholder: `0` | Suffix: **`%`** | Span: `1`
     - `freight_fee` | Label: `Freight Fee` | Type: **`currency`** | Prefix: **`$`** | Suffix: **`USD`** | Span: `1`
     - `subtotal` | Label: `Subtotal` | Type: **`computed`** | Prefix: **`$`** | Suffix: **`USD`** | Formula: **`qty * unit_price`** | Span: `1`
     - `net_total` | Label: `Net Total` | Type: **`computed`** | Prefix: **`$`** | Suffix: **`USD`** | Formula: **`round(subtotal * (1 - discount_pct / 100) + freight_fee, 2)`** | Span: `2`
     - `director_note` | Label: `Director Discount Note` | Type: **`textarea`** | Placeholder: `Required justification for large discount…` | Span: `2` | **Visible If:** `discount_pct` `gt` `10`
   - Reason: `"Initial RFQ form with live lookups and chained formulas"` → **`Save & Sync Docs`**.
4. **Configure the Workflow** (**Workflow Designer** tab):
   - States: `DRAFT`, `IN_REVIEW`, `APPROVED`, `SENT_TO_BUYER`, `REJECTED` (Initial: `DRAFT`).
   - Transitions:
     - `Submit Quote`: `DRAFT` → `IN_REVIEW` (Roles: `*`, Blue)
     - `Approve Quote`: `IN_REVIEW` → `APPROVED` (Roles: `ADMIN, CFO`, Green)
     - `Send to Buyer`: `APPROVED` → `SENT_TO_BUYER` (Roles: `ADMIN, SALES`, Indigo)
     - `Reject`: `IN_REVIEW` → `REJECTED` (Roles: `ADMIN, CFO`, Red)
   - Reason: `"RFQ approval lifecycle"` → **`Save Workflow & Sync Docs`**.
5. **Add a Custom Button** (**Buttons & Logic** tab):
   - Label: **`+$250 Express Freight`** | Roles: `ADMIN, SALES` | Color: `#7c3aed`
   - Confirm: `"Add $250 express freight surcharge?"`
   - Steps:
     1. `increment_field` → `freight_fee` by `250`
     2. `set_field` → `priority` to `URGENT`
     3. `log_event` → `EXPRESS_FREIGHT_ADDED`
     4. `show_message` → `Added $250 express freight & recalculated Net Total.`
   - Click **`Save Custom Button & Sync Docs`**.
6. **Test Live & Publish** (**Preview & Publish** tab):
   - Click **`+ New Record`**, pick a real **Buyer** & **Product** from DuckDB, enter `qty = 20`, `unit_price = 1200`, `discount_pct = 5`, `freight_fee = 500`.
   - Observe **`subtotal = $24,000`** and **`net_total = $23,300`** update live before saving!
   - Change `discount_pct` to `15` → watch **`Director Discount Note`** appear automatically!
   - Save, click **`+$250 Express Freight`**, watch `freight_fee` become `750`, `priority` become `URGENT`, and `net_total` recalculate automatically.
   - Click **`Submit Quote`** → status moves `DRAFT` → `IN_REVIEW`.
7. **Inspect Auto-Generated Documentation:**
   - Click **`View Auto-Docs`** → open **Auto-Generated App Specs → `Export Quote Requests (export_quote_requests)`** and check **`CHANGELOG_UI.md`**.

---

## 11. Complete REST API Reference (MCP-Ready)

| Method & Path | Access | Purpose |
|---|---|---|
| `GET /api/v1/builder/lookup-sources` | Dev / Admin | List 9 allow-listed live ERP lookup sources |
| `GET /api/v1/builder/lookups/{source}?q=&limit=` | Authenticated | Search live records for a `relation` field |
| `GET /api/v1/builder/entities` | Dev / Admin | List all low-code apps |
| `POST /api/v1/builder/entities` | Dev / Admin (`LOW_CODE_EDIT`) | Create new app + blank layout/workflow + auto-doc |
| `DELETE /api/v1/builder/entities/{entity_key}` | Dev / Admin | Hide app (preserves records) |
| `GET /api/v1/builder/variants` | Dev / Admin | List all ERP variants |
| `POST /api/v1/builder/variants` | Dev / Admin | Create ERP variant |
| `DELETE /api/v1/builder/variants/{variant_key}` | Dev / Admin | Delete non-default variant |
| `GET /api/v1/builder/schema/{entity_key}?variant=` | Dev / Admin | Fetch combined layout + workflow + buttons |
| `PUT /api/v1/builder/layouts/{entity_key}` | Dev / Admin | Validate, version, save layout & sync docs |
| `PUT /api/v1/builder/workflows/{entity_key}` | Dev / Admin | Validate, version, save workflow & sync docs |
| `POST /api/v1/builder/actions` | Dev / Admin | Create custom button + safe step pipeline |
| `DELETE /api/v1/builder/actions/{action_id}` | Dev / Admin | Delete custom button & sync docs |
| `GET /api/v1/builder/revisions?target_key=` | Dev / Admin | List immutable revision history |
| `POST /api/v1/builder/revisions/{rev_id}/rollback` | Dev / Admin | Roll back layout/workflow revision safely |
| `GET /api/v1/builder/export-bundle` | Dev / Admin | Export full JSON metadata bundle |
| `POST /api/v1/builder/import-bundle` | Dev / Admin | Additive upsert of JSON bundle & sync docs |
| `GET /api/v1/builder/records/{entity_key}` | Authenticated | List records for an app |
| `POST /api/v1/builder/records/{entity_key}` | Authenticated | Create record (auto-evaluates `computed` fields) |
| `PUT /api/v1/builder/records/{entity_key}/{record_id}` | Authenticated | Update record (re-evaluates `computed` fields) |
| `DELETE /api/v1/builder/records/{entity_key}/{record_id}` | Authenticated | Delete record |
| `POST /api/v1/builder/execute/{entity_key}/{record_id}/{action_id}` | Authenticated (role & condition enforced) | Run custom button OR workflow transition safely |

---

## 12. Troubleshooting Quick Reference

| Issue | Likely Cause | Fix |
|---|---|---|
| Cannot see **`Dev`** pill in Navbar | User lacks `DEV_MODE_ACCESS` / `LOW_CODE_EDIT` / `DOCS_ACCESS` | Log in as `ADMIN` / `DEVELOPER`, or assign the `DEVELOPER` role in **User Management → Roles** |
| Save Layout returns error | Duplicate/uppercase `field.key`, missing section title, invalid `lookup_source`, or disallowed formula syntax | Use unique lowercase `a-z0-9_` keys; use only `+ - * / % ( )` and `round/min/max/abs` in formulas |
| Custom button doesn't appear on a row | Role mismatch or `condition` evaluates false | Check `allowed_roles` (`*` or exact role) and verify record field values against the condition |
| `computed` field shows `0` | Referenced field key typo or division by zero | Match exact lowercase `field_key` spelling (case-sensitive in AST/JS evaluator) |
| `403` on `/api/v1/docs` | Caller token lacks `DEV_MODE_ACCESS` or `DOCS_ACCESS` | Re-login with an Admin/Developer account |
| `403 MODULE_DISABLED` on core ERP API | Module unchecked in **Settings Studio → Modules & Labels** | Re-enable the module checkbox and click **Save Settings** (takes effect immediately) |
