# 06 — HR, Payroll, Assets & Workspace

---

## 1. Employees & HR Profiles (`/api/v1/employees`)
- **Backend:** `backend/app/api/v1/endpoints/employees.py` (22 routes)
- **Frontend:** `src/components/hr/HrDashboard.jsx`, `src/components/employees/EmployeeList.jsx`, `src/components/hr/EmployeeProfile.jsx`, `src/components/hr/DocumentGeneratorModal.jsx`
- **Tables:** `employees`, `employee_onboarding`, `employee_history`, `employee_compliance`, `employee_exits`

### Key Fixes Applied
- **Security (IDOR fix):** `POST /api/v1/employees/exits/{id}/withdraw` now verifies `assert_self_or_permissions(current_user, existing["employee_id"], "EMPLOYEES_EDIT", "HRDASHBOARDS_ACCESS")`.
- `EmployeeProfile.jsx`: Fixed mismatched API paths (`api.getLeaveBalance`, `api.toggleOnboardingItem` with rollback on error); added `.print-document` to F&F Settlement modal; rendered dynamic `CLEARED ✓` / `PENDING` badges instead of hardcoded green.
- `DocumentGeneratorModal.jsx`: Added `.print-document`, wired `Download PDF` button to `/api/v1/pdf/hr-letter/{emp_id}`, replaced hardcoded `38400` base CTC with employee CTC, and wired `conductRating` state.

---

## 2. Attendance, Leaves, Overtime, Shifts & Timesheets (`/api/v1/attendance`, `/api/v1/overtime`)
- **Backend:** `backend/app/api/v1/endpoints/attendance.py` (23 + 3 routes)
- **Frontend:** `src/components/attendance/AttendanceView.jsx`
- **Tables:** `attendance_logs`, `leave_requests`, `leave_balances`, `holidays`, `overtime_logs`, `attendance_regularizations`, `shift_assignments`, `weekly_timesheets`

### Key Fixes Applied
- `AttendanceView.jsx`: Fixed `ts.mon_hours ?? 0` (previously rendered `0h` as `8h`); added `.print-document` to Timesheet Audit modal.

### Remaining Backlog
- Remove duplicate `/attendance/overtime/logs` aliases once all callers standardize on `/overtime/logs`.
- Remove silent `EMP-001` fallback creation on unknown IDs in `update_leave_status` / `update_timesheet_status`.
- Read default leave quotas from `erp_studio_settings.leave_quotas` instead of hardcoded `18/12/6` vs `21/10/7`.

---

## 3. Payroll (`/api/v1/payroll`)
- **Backend:** `backend/app/api/v1/endpoints/payroll.py` (9 routes)
- **Frontend:** `src/components/payroll/PayrollView.jsx`, `src/components/portal/EmployeePortal.jsx`
- **Tables:** `payroll_runs`, `payroll_records`, `salary_structures`
- **PDF:** `GET /api/v1/pdf/payslip/{record_id}` (wired in `EmployeePortal.jsx`)

### Key Fixes Applied
- `payroll.py`: `generate_monthly_payroll()` now filters `overtime_logs` by matching `month_year` prefix (`YYYY-MM`) instead of summing all historical overtime; returns actual `generated_count` and rounded totals.
- `api.js`: Removed dangerous **fake 5-row ACH CSV fallback** inside `downloadBankTransferFile()` (returns `false` on error).
- `EmployeePortal.jsx`: Fixed Gross Pay calculation to include `overtime_pay`.

### Remaining Backlog
- Separate `pf`, `tax`, `allowances`, and `overtime_pay` columns cleanly instead of `65%/35%` UI split.
- Add employee/branch currency column on `payroll_records`, `payroll_runs`, and `salary_structures`.

---

## 4. Performance & Recruitment (`/api/v1/performance`, `/api/v1/recruitment`)
- **Backend:** `performance.py` (5 routes), `recruitment.py` (10 routes)
- **Frontend:** `PerformanceView.jsx`, `RecruitmentView.jsx`
- **Tables:** `performance_goals`, `performance_reviews`, `job_requisitions`, `candidates`, `interviews`

### Key Fixes Applied
- `PerformanceView.jsx`: Fixed rubric key mismatch (`okr_achievement ?? okr`, `functional_quality ?? functional`, `collaboration_values ?? collaboration`, `innovation_efficiency ?? innovation`, `learning_agility ?? agility`, `strategic_leadership ?? leadership`).

### Remaining Backlog
- Add typed Pydantic models on `recruitment.py` and `performance.py` (`submit_performance_review`).
- Wire Interview Scheduling tab in `RecruitmentView` and use `api.getNextEmployeeCode()` during onboarding.

---

## 5. Assets Management (`/api/v1/assets`)
- **Backend:** `backend/app/api/v1/endpoints/assets.py` (9 routes)
- **Frontend:** `src/components/assets/AssetManagement.jsx`
- **Tables:** `assets`, `asset_types` *(note: remove 5 duplicate `CREATE TABLE` blocks in `schema_migration.py` during next migration)*
- **PDF:** `GET /api/v1/pdf/asset-handover/{asset_id}`

### Key Fixes Applied
- Removed `"LIVE ERP REVERSE-ENGINEERED"` dev badge; passed `loading={loading}` and `onExport={handleExportCSV}` to `DataTable`.

---

## 6. Calendar & Workspace / Task Planner (`/api/v1/calendar`, `/api/v1/tasks`)
- **Backend:** `calendar.py` (3 routes), `tasks.py` (6 routes)
- **Frontend:** `src/components/calendar/RealtimeCalendar.jsx`, `src/components/workspace/TodoPlanner.jsx`
- **Tables:** `calendar_events`, `workspace_tasks`, `task_comments`

### Key Fixes Applied
- `RealtimeCalendar.jsx`: Replaced hardcoded `2026-09-05` initial/today date with live `new Date()`; fixed broken PM → AM timestamp conversion (`02:00 PM` → `14:00:00`) with distinct `end_time`.
- `TodoPlanner.jsx`: Replaced visible literal `$\rightarrow$` with `→` (2 locations), added `REOPENED` status badge style, and locked `!user` out of admin staff switcher.
