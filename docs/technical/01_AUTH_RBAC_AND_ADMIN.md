# 01 — Auth, RBAC & Administration

## Components & Source Files
- **Backend:** `backend/app/api/v1/endpoints/auth.py` (5 routes), `backend/app/api/v1/endpoints/admin.py` (54 routes)
- **Core Security & RBAC:** `backend/app/core/security.py`, `core/deps.py`, `core/permissions.py`
- **Frontend:** `src/context/AuthContext.jsx`, `src/utils/rbac.js`, `src/components/auth/LoginPage.jsx`, `src/components/admin/UserManagementView.jsx`, `src/components/admin/MastersAdminView.jsx`

## 1. Authentication (`/api/v1/auth`)
| Method | Path | Auth | Behavior |
|---|---|---|---|
| `GET` | `/api/v1/auth/config` | Public | Returns `env`, `exposeDemoLogin`, `allowDemoSwitch`, live `companyName`/`logoUrl`/`faviconUrl` from `admin_company_profiles`, and email-only `demoAccounts` in dev (**no plaintext passwords sent**) |
| `POST` | `/api/v1/auth/login` | Public | Verifies `PBKDF2-HMAC-SHA256` password, rejects `INACTIVE` accounts (`403`), returns JWT + resolved `permissions[]` |
| `GET` | `/api/v1/auth/me` | Bearer | Returns live profile & freshly resolved permissions |
| `POST` | `/api/v1/auth/switch` | Bearer + **Super Admin Only** | Strictly gated to `current_user["is_super_admin"]` (`ADMIN` / `IV_ADMIN`). Non-admins receive `403 Forbidden` |
| `GET` | `/api/v1/auth/users` | Bearer | Returns active user directory (requires `USERS_ACCESS`, `EMPLOYEES_ACCESS`, super admin, or dev `ALLOW_DEMO_SWITCH`) |

### Key Frontend Fixes
- `LoginPage.jsx`: No plaintext demo passwords bundled; dynamic branding from `authConfig`; password visibility toggle; `htmlFor`/`id` accessibility; `try/catch` error handling; theme-aware gradient.
- `AuthContext.jsx`: Listens to `soilex:unauthorized` event to clear stale tokens globally on `401`.

## 2. Role-Based Access Control (RBAC)
- `src/utils/rbac.js` maps role aliases (`HR_MANAGER → HR`, `QUALITY_MANAGER → QC`, `TRADE_OFFICER → OPERATIONS`), defines `TAB_PERMISSION_MAP`, `canAccessTab()`, `hasPermission()`, `hasAnyPermission()`, `isSuperAdmin()`, and `getDefaultLandingTab()`.
- `api/v1/api.py` enforces `Depends(get_current_user)` globally on all business routers except public `/auth/*` and `/studio/branding` + `/studio/files/{filename}`.
- `UserManagementView.jsx`: Full CRUD for **Permissions**, **Roles**, and **Users** plus CSV bulk import. `"Test Role"` impersonation button is rendered **only** for `ADMIN` / `IV_ADMIN`, and failed switches display an explicit error toast.

## 3. Administrative Masters & System (`/api/v1/admin`)
| Domain | Endpoints |
|---|---|
| Permissions | `GET/POST /permissions`, `GET /permissions-catalog`, `PATCH/DELETE /permissions/{perm_id}` |
| Roles | `GET/POST /roles`, `PATCH/DELETE /roles/{role_id}` |
| Users | `GET/POST /users`, `POST /users/bulk-import`, `PATCH/DELETE /users/{id}` |
| Company & Branches | `GET/POST /company-profiles`, `GET/POST /branches`, `GET /facilities` |
| Logistics Masters | `GET/POST/DELETE /ports`, `/transporters`, `/countries`, `/qc-parties`, `/notify-parties`, `/payees` |
| Finance Masters | `GET/POST/DELETE /banks`, `GET/POST /expense-categories`, `GET/POST /vendors` |
| Operations Masters | `GET/POST /master-warehouses`, `/master-locations`, `/settings`, `/common-pages` |
| Diagnostics | `GET /access-logs`, `GET /system-info` |

### Tables
`users`, `roles`, `permissions`, `admin_company_profiles`, `admin_branches`, `admin_banks`, `admin_ports`, `admin_qc_parties`, `admin_notify_parties`, `admin_payees`, `admin_vendors`, `admin_expense_categories`, `admin_warehouses`, `admin_locations`, `admin_transporters`, `admin_countries`, `admin_global_settings`, `admin_common_pages`, `admin_access_logs`.

### Known Remaining Improvements
- `MastersAdminView.jsx` CSV crash (double `link.click()`/`removeChild()`) is **fixed** (now includes formula-injection neutralization). Add `PUT`/`PATCH`/`DELETE` UI forms for master records (16/17 tabs are still read-only in `MastersAdminView`).
- `admin.py` bulk import default password in `api.js` was cleared (`''`). Enforce explicit strong passwords on the backend.
- Add middleware to automatically log mutating HTTP events to `admin_access_logs`.

## 4. `WORKSPACE UX` Permissions & Dedicated Roles (25 Roles / 415 Permissions)
Added in `backend/app/core/permissions.py` and auto-seeded into DuckDB via `seed_database()`:

| Role Key (ID) | Permissions Granted |
|---|---|
| `EXECUTIVE_INSIGHTS_VIEWER` (`18`) | `EXECUTIVE_INSIGHTS_ACCESS`, `PARTNER_CONCENTRATION_ACCESS`, `GLOBAL_DATE_FILTER_ACCESS`, `EXPORTDASHBOARDS_ACCESS`, `REPORTS_ACCESS` |
| `QUICK_CREATE_USER` (`19`) | `QUICK_CREATE_ACCESS` |
| `APPROVAL_INBOX_APPROVER` (`20`) | `APPROVAL_INBOX_ACCESS`, `APPROVAL_INBOX_ACTION` |
| `SIDEBAR_PERSONALIZER` (`21`) | `SIDEBAR_FAVORITES_ACCESS` |
| `ROLE_WORKSPACE_USER` (`22`) | `ROLE_WORKSPACE_ACCESS`, `GLOBAL_DATE_FILTER_ACCESS` |
| `RECORD_DRAWER_VIEWER` (`23`) | `RECORD_DRAWER_ACCESS` |
| `ACTIVITY_COLLABORATOR` (`24`) | `ACTIVITY_TIMELINE_ACCESS`, `ACTIVITY_TIMELINE_CREATE` |
| `ONBOARDING_GUIDE_USER` (`25`) | `ONBOARDING_CHECKLIST_ACCESS` |

`ADMIN` (`1`) and `IV_ADMIN` (`6`) automatically receive all 12 `WORKSPACE UX` permissions via `ALL_PERMISSION_CODES` sync in `seed_data.py`.
