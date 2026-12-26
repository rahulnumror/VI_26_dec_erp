/**
 * SOILEX Life Science ERP — Frontend API Service
 * ================================================
 * Lightweight fetch-based API client for communicating with the FastAPI backend.
 *
 * - Base URL: Uses Vite proxy (/api/v1) in development, or VITE_API_URL env variable in production.
 * - Automatic JSON unwrapping from the standard { success, data, message } envelope.
 * - Fail-safe fallback: If the backend is offline, methods return null so the UI
 *   can gracefully fall back to local in-memory mock data.
 */

const BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

class ApiService {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.token = typeof window !== 'undefined' ? localStorage.getItem('soilex_token') : null;
  }

  setToken(token) {
    this.token = token;
  }

  _headers() {
    const h = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (this.token) {
      h['Authorization'] = `Bearer ${this.token}`;
    }
    return h;
  }

  async _request(method, path, body = null) {
    const url = `${this.baseUrl}${path}`;
    const options = {
      method,
      headers: this._headers(),
    };
    if (body && method !== 'GET') {
      options.body = JSON.stringify(body);
    }

    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        this.lastError = errorData?.detail || errorData?.message || `HTTP ${response.status}`;
        if (response.status === 401 && !path.startsWith('/auth/login')) {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('soilex:unauthorized'));
          }
        }
        console.warn(`[API ${method}] ${path} — ${response.status}`, errorData);
        return null;
      }
      this.lastError = null;
      const json = await response.json();
      // Unwrap standard envelope
      return json.data !== undefined ? json.data : json;
    } catch (err) {
      this.lastError = err?.message || 'Backend offline or unreachable';
      console.warn(`[API ${method}] ${path} — Backend offline or unreachable`, err.message);
      return null;
    }
  }

  // ──────────────────── Auth ────────────────────
  async getAuthConfig() {
    return this._request('GET', '/auth/config');
  }

  async login(email, password) {
    return this._request('POST', '/auth/login', { email, password });
  }

  async getProfile() {
    return this._request('GET', '/auth/me');
  }

  async getAvailableUsers() {
    return this._request('GET', '/auth/users');
  }

  async switchUser(email) {
    return this._request('POST', '/auth/switch', { email });
  }
  async changePassword(currentPassword, newPassword) {
    return this._request('POST', '/auth/change-password', { current_password: currentPassword, new_password: newPassword });
  }
  async adminResetPassword(payload) {
    return this._request('POST', '/auth/admin/reset-password', payload);
  }

  // ──────────────────── Dashboard ────────────────────
  async getDashboardSummary(startDate = null, endDate = null) {
    const params = [];
    if (startDate) params.push(`start_date=${encodeURIComponent(startDate)}`);
    if (endDate) params.push(`end_date=${encodeURIComponent(endDate)}`);
    const qs = params.length ? `?${params.join('&')}` : '';
    return this._request('GET', `/dashboard/executive-summary${qs}`);
  }

  async getPresentationCharts() {
    return this._request('GET', '/dashboard/presentation-charts');
  }

  async getDashboardBusinessInsights(startDate = null, endDate = null) {
    const params = [];
    if (startDate) params.push(`start_date=${encodeURIComponent(startDate)}`);
    if (endDate) params.push(`end_date=${encodeURIComponent(endDate)}`);
    const qs = params.length ? `?${params.join('&')}` : '';
    return this._request('GET', `/dashboard/business-insights${qs}`);
  }

  // ──────────────────── Workspace UX & Approvals ────────────────────
  async getApprovalInbox() {
    return this._request('GET', '/workspace-ux/approval-inbox');
  }

  async takeApprovalAction(payload) {
    return this._request('POST', '/workspace-ux/approval-inbox/action', payload);
  }

  async getRecordActivity(entityType, entityId) {
    return this._request('GET', `/workspace-ux/activity/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`);
  }

  async postRecordActivity(payload) {
    return this._request('POST', '/workspace-ux/activity', payload);
  }

  async getRecordPreview(entityType, entityId) {
    return this._request('GET', `/workspace-ux/record-preview/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`);
  }

  async getOnboardingStatus() {
    return this._request('GET', '/workspace-ux/onboarding-status');
  }

  async getImportDashboardSummary(category = null, year = null) {
    const params = [];
    if (category && category !== 'ALL') params.push(`category=${encodeURIComponent(category)}`);
    if (year && year !== 'ALL') params.push(`year=${encodeURIComponent(year)}`);
    const qs = params.length ? `?${params.join('&')}` : '';
    return this._request('GET', `/dashboard/import-summary${qs}`);
  }

  // ──────────────────── Products ────────────────────
  async getProducts(category = null, search = null) {
    let qs = '';
    const params = [];
    if (category && category !== 'ALL') params.push(`category=${encodeURIComponent(category)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    if (params.length) qs = '?' + params.join('&');
    return this._request('GET', `/products${qs}`);
  }

  async createProduct(product) {
    return this._request('POST', '/products', product);
  }

  async updateProduct(id, updates) {
    return this._request('PUT', `/products/${id}`, updates);
  }

  async deleteProduct(id) {
    return this._request('DELETE', `/products/${id}`);
  }

  // ──────────────────── Trade ────────────────────
  async getContracts(type = null) {
    const qs = type ? `?type=${type}` : '';
    return this._request('GET', `/trade/contracts${qs}`);
  }

  async createContract(contract) {
    return this._request('POST', '/trade/contracts', contract);
  }

  async getShipments() {
    return this._request('GET', '/trade/shipments');
  }

  async createShipment(shipment) {
    return this._request('POST', '/trade/shipments', shipment);
  }

  async getContainers() {
    return this._request('GET', '/trade/containers');
  }

  async createContainer(container) {
    return this._request('POST', '/trade/containers', container);
  }

  async updateContainerStatus(id, newStatus) {
    return this._request('PATCH', `/trade/containers/${id}/status?new_status=${encodeURIComponent(newStatus)}`);
  }

  // ──────────────────── Partners ────────────────────
  async getPartners(type = null) {
    const qs = type && type !== 'ALL' ? `?type=${type}` : '';
    return this._request('GET', `/partners${qs}`);
  }

  async createPartner(partner) {
    return this._request('POST', '/partners', partner);
  }

  // ──────────────────── Employees ────────────────────
  async getEmployees(department = null, search = null) {
    const params = [];
    if (department && department !== 'ALL') params.push(`department=${encodeURIComponent(department)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/employees${qs}`);
  }

  async createEmployee(employee) {
    return this._request('POST', '/employees', employee);
  }

  async updateEmployee(id, updates) {
    return this._request('PUT', `/employees/${id}`, updates);
  }

  async deleteEmployee(id) {
    return this._request('DELETE', `/employees/${id}`);
  }

  // ──────────────────── Partners (extended) ────────────────────
  async updatePartner(id, updates) {
    return this._request('PUT', `/partners/${id}`, updates);
  }

  async deletePartner(id) {
    return this._request('DELETE', `/partners/${id}`);
  }

  // ──────────────────── Attendance ────────────────────
  async getAttendanceLogs(date = null) {
    const qs = date ? `?date=${date}` : '';
    return this._request('GET', `/attendance/logs${qs}`);
  }

  async clockIn(employeeId, location = 'Hanoi HQ / Factory') {
    return this._request('POST', '/attendance/clock-in', {
      employee_id: employeeId,
      location,
      source: 'WEB_SIMULATOR'
    });
  }

  async getLeaveRequests() {
    return this._request('GET', '/attendance/leaves');
  }

  async submitLeaveRequest(leaveData) {
    return this._request('POST', '/attendance/leaves', leaveData);
  }

  // ──────────────────── Payroll ────────────────────
  async getPayrollRecords(monthYear = null) {
    const qs = monthYear ? `?month_year=${encodeURIComponent(monthYear)}` : '';
    return this._request('GET', `/payroll/records${qs}`);
  }

  async generatePayroll(monthYear) {
    return this._request('POST', '/payroll/generate', { month_year: monthYear });
  }

  async getPayrollRuns() {
    return this._request('GET', '/payroll/runs');
  }

  async approvePayrollRun(id) {
    return this._request('PATCH', `/payroll/runs/${id}/approve`);
  }

  async disbursePayrollRun(id) {
    return this._request('POST', `/payroll/runs/${id}/disburse`);
  }

  async downloadBankTransferFile(id, filename = 'bank_disbursement.csv') {
    try {
      const headers = {};
      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }
      let res = await fetch(`${this.baseUrl}/payroll/runs/${encodeURIComponent(id)}/bank-file`, {
        headers,
      });
      if (!res.ok) {
        // Fallback to month_year query
        res = await fetch(`${this.baseUrl}/payroll/bank-file?month_year=${encodeURIComponent(id)}`, {
          headers,
        });
      }
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        throw new Error(errBody?.detail || errBody?.message || `Download failed (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      return true;
    } catch (err) {
      console.error('[API] Bank transfer file download failed:', err);
      return false;
    }
  }

  async getNextEmployeeCode() {
    return this._request('GET', '/employees/next-code');
  }

  // ──────────────────── Calendar ────────────────────
  async getCalendarEvents(eventType = null) {
    const qs = eventType ? `?event_type=${eventType}` : '';
    return this._request('GET', `/calendar/events${qs}`);
  }

  async createCalendarEvent(event) {
    return this._request('POST', '/calendar/events', event);
  }

  async deleteCalendarEvent(id) {
    return this._request('DELETE', `/calendar/events/${id}`);
  }

  // ──────────────────── Tasks ────────────────────
  async getTasks(category = null, assignedTo = null) {
    const params = new URLSearchParams();
    if (category && category !== 'ALL') params.append('category', category);
    if (assignedTo && assignedTo !== 'ALL') params.append('assigned_to', assignedTo);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this._request('GET', `/tasks${qs}`);
  }

  async createTask(task) {
    return this._request('POST', '/tasks', task);
  }

  async toggleTask(id) {
    return this._request('PATCH', `/tasks/${id}/toggle`);
  }

  async deleteTask(id) {
    return this._request('DELETE', `/tasks/${id}`);
  }

  async updateTaskStatus(id, { status, hold_reason, hold_comments, resolution_notes, comment, user }) {
    return this._request('PATCH', `/tasks/${id}/status`, {
      status,
      hold_reason,
      hold_comments,
      resolution_notes,
      comment,
      user
    });
  }

  async addTaskComment(id, { comment, user }) {
    return this._request('POST', `/tasks/${id}/comment`, { comment, user });
  }

  // ──────────────────── Reports ────────────────────
  async getExportRevenueAnalytics() {
    return this._request('GET', '/reports/export-revenue');
  }

  async getAuditLogs() {
    return this._request('GET', '/reports/audit-logs');
  }

  // ──────────────────── Admin & IAM ────────────────────
  async getFacilities() {
    return this._request('GET', '/admin/facilities');
  }

  async getSystemInfo() {
    return this._request('GET', '/admin/system-info');
  }

  async getUsers() {
    return this._request('GET', '/admin/users');
  }

  async createUser(data) {
    return this._request('POST', '/admin/users', data);
  }

  async updateUser(id, data) {
    return this._request('PATCH', `/admin/users/${id}`, data);
  }

  async deleteUser(id) {
    return this._request('DELETE', `/admin/users/${id}`);
  }

  async bulkImportUsers(csvText, defaultPassword = '') {
    return this._requestWithDetail('POST', '/admin/users/bulk-import', {
      csv_text: csvText,
      default_password: defaultPassword,
    });
  }

  async getPermissionsCatalog() {
    return this._request('GET', '/admin/permissions-catalog');
  }

  async getRoles() {
    return this._request('GET', '/admin/roles');
  }

  async _requestWithDetail(method, path, body = null) {
    const url = `${this.baseUrl}${path}`;
    const options = {
      method,
      headers: this._headers(),
    };
    if (body && method !== 'GET') {
      options.body = JSON.stringify(body);
    }
    try {
      const response = await fetch(url, options);
      const json = await response.json().catch(() => null);
      if (!response.ok) {
        return { ok: false, error: json?.detail || json?.message || `HTTP ${response.status}` };
      }
      return { ok: true, data: json?.data !== undefined ? json.data : json, message: json?.message };
    } catch (err) {
      return { ok: false, error: err.message || 'Backend unreachable' };
    }
  }

  async createRole(data) {
    return this._requestWithDetail('POST', '/admin/roles', data);
  }

  async updateRole(id, data) {
    return this._requestWithDetail('PATCH', `/admin/roles/${id}`, data);
  }

  async deleteRole(id) {
    return this._requestWithDetail('DELETE', `/admin/roles/${id}`);
  }

  async getPermissions() {
    return this._request('GET', '/admin/permissions');
  }

  async createPermission(data) {
    return this._requestWithDetail('POST', '/admin/permissions', data);
  }

  async updatePermission(id, data) {
    return this._requestWithDetail('PATCH', `/admin/permissions/${id}`, data);
  }

  async deletePermission(id) {
    return this._requestWithDetail('DELETE', `/admin/permissions/${id}`);
  }

  async clockOut(employeeId, location = 'Mobile / Geo Punch') {
    return this._request('POST', '/attendance/clock-out', {
      employee_id: employeeId,
      source: 'MOBILE_GEO',
      location,
    });
  }

  // ──────────────────── Health ────────────────────
  async healthCheck() {
    return this._request('GET', '/health');
  }

  // ──────────────────── Recruitment ────────────────────
  async getJobRequisitions(status = null) {
    const qs = status ? `?status=${status}` : '';
    return this._request('GET', `/recruitment/requisitions${qs}`);
  }
  async createJobRequisition(data) { return this._request('POST', '/recruitment/requisitions', data); }
  async updateJobRequisition(id, data) { return this._request('PATCH', `/recruitment/requisitions/${id}`, data); }
  async getCandidates(jdId = null, stage = null) {
    const params = new URLSearchParams();
    if (jdId) params.append('jd_id', jdId);
    if (stage) params.append('stage', stage);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this._request('GET', `/recruitment/candidates${qs}`);
  }
  async createCandidate(data) { return this._request('POST', '/recruitment/candidates', data); }
  async updateCandidate(id, data) { return this._request('PATCH', `/recruitment/candidates/${id}`, data); }
  async deleteCandidate(id) { return this._request('DELETE', `/recruitment/candidates/${id}`); }
  async getInterviews(candidateId = null) {
    const qs = candidateId ? `?candidate_id=${candidateId}` : '';
    return this._request('GET', `/recruitment/interviews${qs}`);
  }
  async createInterview(data) { return this._request('POST', '/recruitment/interviews', data); }
  async updateInterview(id, data) { return this._request('PATCH', `/recruitment/interviews/${id}`, data); }

  // ──────────────────── HR Extras ────────────────────
  async approveLeave(id, status, remarks = '') {
    return this._request('PATCH', `/attendance/leaves/${id}`, { status, remarks });
  }
  async getAttendanceStats() { return this._request('GET', '/attendance/stats'); }
  async getLeaveBalance(employeeId) { return this._request('GET', `/attendance/leaves/balance/${employeeId}`); }
  async getHolidays(branch = null) {
    const qs = branch ? `?branch=${branch}` : '';
    return this._request('GET', `/attendance/holidays${qs}`);
  }
  async getEmployeeSummary() { return this._request('GET', '/employees/summary'); }
  async getEmployeeAttendanceHistory(id) { return this._request('GET', `/employees/${id}/attendance`); }
  async getEmployeeLeaveHistory(id) { return this._request('GET', `/employees/${id}/leaves`); }
  async getEmployeePayrollHistory(id) { return this._request('GET', `/employees/${id}/payroll`); }
  async getEmployeeOnboarding(id) { return this._request('GET', `/employees/${id}/onboarding`); }
  async toggleOnboardingItem(empId, itemId) { return this._request('PATCH', `/employees/${empId}/onboarding/${itemId}`, {}); }
  async getEmploymentHistory(id) { return this._request('GET', `/employees/${id}/history`); }
  async getSalaryStructure(employeeId) { return this._request('GET', `/payroll/salary-structure/${employeeId}`); }
  async updateSalaryStructure(data) { return this._request('POST', '/payroll/salary-structure', data); }
  async getOvertimeLogs() { return this._request('GET', '/overtime/logs'); }
  async createOvertimeLog(data) { return this._request('POST', '/overtime/logs', data); }
  async updateOvertimeStatus(id, status, approvedBy = 'HR Manager') { 
    return this._request('PATCH', `/overtime/logs/${id}`, { status, approved_by: approvedBy }); 
  }

  // ──────────────────── Production Workforce & Compliance ────────────────────
  async getRegularizations(employeeId = null, status = null) {
    const params = new URLSearchParams();
    if (employeeId) params.append('employee_id', employeeId);
    if (status) params.append('status', status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this._request('GET', `/attendance/regularizations${qs}`);
  }
  async createRegularization(data) { return this._request('POST', '/attendance/regularizations', data); }
  async updateRegularizationStatus(id, status, approvedBy = 'HR Manager') {
    return this._request('PATCH', `/attendance/regularizations/${id}`, { status, approved_by: approvedBy });
  }

  async getShiftRoster(branch = null, department = null) {
    const params = new URLSearchParams();
    if (branch) params.append('branch', branch);
    if (department) params.append('department', department);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this._request('GET', `/attendance/shifts${qs}`);
  }
  async assignShift(data) { return this._request('POST', '/attendance/shifts/assign', data); }

  async getEmployeeCompliance(employeeId) { return this._request('GET', `/employees/${employeeId}/compliance`); }
  async updateEmployeeCompliance(employeeId, data) { return this._request('POST', `/employees/${employeeId}/compliance`, data); }

  async getPerformanceGoals(employeeId = null, quarter = null) {
    const params = new URLSearchParams();
    if (employeeId) params.append('employee_id', employeeId);
    if (quarter) params.append('quarter', quarter);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this._request('GET', `/performance/goals${qs}`);
  }
  async createPerformanceGoal(data) { return this._request('POST', '/performance/goals', data); }
  async updatePerformanceGoal(id, data) { return this._request('PATCH', `/performance/goals/${id}`, data); }

  async getPerformanceReviews(employeeId = null, cycle = null) {
    const params = new URLSearchParams();
    if (employeeId) params.append('employee_id', employeeId);
    if (cycle) params.append('cycle', cycle);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this._request('GET', `/performance/reviews${qs}`);
  }
  async submitPerformanceReview(data) { return this._request('POST', '/performance/reviews', data); }

  async getAllExits() { return this._request('GET', '/employees/exits/all'); }
  async getEmployeeExit(empId) { return this._request('GET', `/employees/${empId}/exit`); }
  async submitExitRequest(data) { return this._request('POST', '/employees/exits/submit', data); }
  async updateExitStatus(id, data) { return this._request('PATCH', `/employees/exits/${id}`, data); }
  async withdrawExitRequest(id) { return this._request('POST', `/employees/exits/${id}/withdraw`); }

  // ──────────────────── Corporate Weekly Timesheets ────────────────────
  async getTimesheets(employeeId = null, weekStart = null) {
    const params = new URLSearchParams();
    if (employeeId) params.append('employee_id', employeeId);
    if (weekStart) params.append('week_start', weekStart);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return this._request('GET', `/attendance/timesheets${qs}`);
  }
  async saveTimesheet(data) {
    return this._request('POST', '/attendance/timesheets/save', data);
  }
  async approveTimesheet(id, status = 'APPROVED', approver = 'Manager', extra = {}) {
    const payload = { status, approver, ...extra };
    const res = await this._request('PATCH', `/attendance/timesheets/${id}/status`, payload);
    if (res !== null) return res;
    return this._request('PATCH', `/attendance/timesheets/${id}/approve`, payload);
  }
  async approveAllTimesheets(approver = 'Director Approval', weekStart = null) {
    return this._request('POST', '/attendance/timesheets/approve-all', { approver, week_start: weekStart });
  }

  // ──────────────────── Procurement ────────────────────
  async getPurchaseOrders(status = null, supplierId = null) {
    const params = [];
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    if (supplierId) params.push(`supplier_id=${encodeURIComponent(supplierId)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/procurement/purchase-orders${qs}`);
  }

  async getPurchaseOrder(id) {
    return this._request('GET', `/procurement/purchase-orders/${id}`);
  }

  async createPurchaseOrder(po) {
    return this._request('POST', '/procurement/purchase-orders', po);
  }

  async updatePOStatus(id, update) {
    return this._request('PATCH', `/procurement/purchase-orders/${id}/status`, update);
  }

  async deletePurchaseOrder(id) {
    return this._request('DELETE', `/procurement/purchase-orders/${id}`);
  }

  async getGRNs(poId = null) {
    const qs = poId ? `?po_id=${encodeURIComponent(poId)}` : '';
    return this._request('GET', `/procurement/grns${qs}`);
  }

  async createGRN(grn) {
    return this._request('POST', '/procurement/grns', grn);
  }

  async getProcurementSummary() {
    return this._request('GET', '/procurement/summary');
  }

  // ──────────────────── Finance ────────────────────
  async getSalesOrders(status = null, customerId = null) {
    const params = [];
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    if (customerId) params.push(`customer_id=${encodeURIComponent(customerId)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/finance/sales-orders${qs}`);
  }

  async getSalesOrder(id) {
    return this._request('GET', `/finance/sales-orders/${id}`);
  }

  async createSalesOrder(so) {
    return this._request('POST', '/finance/sales-orders', so);
  }

  async updateSOStatus(id, update) {
    return this._request('PATCH', `/finance/sales-orders/${id}/status`, update);
  }

  async deleteSalesOrder(id) {
    return this._request('DELETE', `/finance/sales-orders/${id}`);
  }

  async getChartOfAccounts(accountType = null) {
    const qs = accountType && accountType !== 'ALL' ? `?account_type=${encodeURIComponent(accountType)}` : '';
    return this._request('GET', `/finance/chart-of-accounts${qs}`);
  }

  async createAccount(account) {
    return this._request('POST', '/finance/chart-of-accounts', account);
  }

  async getJournalEntries(accountId = null, partyName = null, referenceType = null) {
    const params = [];
    if (accountId) params.push(`account_id=${encodeURIComponent(accountId)}`);
    if (partyName) params.push(`party_name=${encodeURIComponent(partyName)}`);
    if (referenceType) params.push(`reference_type=${encodeURIComponent(referenceType)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/finance/journal-entries${qs}`);
  }

  async createJournalEntry(entry) {
    return this._request('POST', '/finance/journal-entries', entry);
  }

  async getInvoices(status = null, customerId = null) {
    const params = [];
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    if (customerId) params.push(`customer_id=${encodeURIComponent(customerId)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/finance/invoices${qs}`);
  }

  async createInvoice(invoice) {
    return this._request('POST', '/finance/invoices', invoice);
  }

  async getPayments(paymentType = null, partyType = null) {
    const params = [];
    if (paymentType && paymentType !== 'ALL') params.push(`payment_type=${encodeURIComponent(paymentType)}`);
    if (partyType) params.push(`party_type=${encodeURIComponent(partyType)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/finance/payments${qs}`);
  }

  async createPayment(payment) {
    return this._request('POST', '/finance/payments', payment);
  }

  async getFinanceSummary() {
    return this._request('GET', '/finance/summary');
  }

  // ──────────────────── Assets Management (Live System) ────────────────────
  async getAssets(branch = null, typeName = null, search = null) {
    const params = [];
    if (branch && branch !== 'ALL') params.push(`branch=${encodeURIComponent(branch)}`);
    if (typeName && typeName !== 'ALL') params.push(`type_name=${encodeURIComponent(typeName)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/assets${qs}`);
  }

  async getAssetById(id) {
    return this._request('GET', `/assets/${id}`);
  }

  async createAsset(asset) {
    return this._request('POST', '/assets', asset);
  }

  async updateAsset(id, asset) {
    return this._request('PUT', `/assets/${id}`, asset);
  }

  async deleteAsset(id) {
    return this._request('DELETE', `/assets/${id}`);
  }

  async getAssetTypes() {
    return this._request('GET', '/assets/types');
  }

  async createAssetType(assetType) {
    return this._request('POST', '/assets/types', assetType);
  }

  async updateAssetType(id, assetType) {
    return this._request('PUT', `/assets/types/${id}`, assetType);
  }

  async deleteAssetType(id) {
    return this._request('DELETE', `/assets/types/${id}`);
  }

  // ──────────────────── Extended Masters (Live Reverse Engineered) ────────────
  async getBanks() {
    return this._request('GET', '/admin/banks');
  }
  async createBank(bank) {
    return this._request('POST', '/admin/banks', bank);
  }
  async deleteBank(id) {
    return this._request('DELETE', `/admin/banks/${id}`);
  }

  async getPorts() {
    return this._request('GET', '/admin/ports');
  }
  async createPort(port) {
    return this._request('POST', '/admin/ports', port);
  }
  async deletePort(id) {
    return this._request('DELETE', `/admin/ports/${id}`);
  }

  async getQcParties() {
    return this._request('GET', '/admin/qc-parties');
  }
  async createQcParty(party) {
    return this._request('POST', '/admin/qc-parties', party);
  }
  async deleteQcParty(id) {
    return this._request('DELETE', `/admin/qc-parties/${id}`);
  }

  async getNotifyParties() {
    return this._request('GET', '/admin/notify-parties');
  }
  async createNotifyParty(party) {
    return this._request('POST', '/admin/notify-parties', party);
  }
  async deleteNotifyParty(id) {
    return this._request('DELETE', `/admin/notify-parties/${id}`);
  }

  async getPayees() {
    return this._request('GET', '/admin/payees');
  }
  async createPayee(payee) {
    return this._request('POST', '/admin/payees', payee);
  }
  async deletePayee(id) {
    return this._request('DELETE', `/admin/payees/${id}`);
  }

  // ──────────────────── Warehouse & Inventory (Live System) ─────────────────
  async getInventoryItems(warehouse = null, category = null, search = null) {
    const params = [];
    if (warehouse && warehouse !== 'ALL') params.push(`warehouse=${encodeURIComponent(warehouse)}`);
    if (category && category !== 'ALL') params.push(`category=${encodeURIComponent(category)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/inventory/items${qs}`);
  }

  async createInventoryItem(item) {
    return this._request('POST', '/inventory/items', item);
  }

  async getWarehouseTransactions(type = null, search = null) {
    const params = [];
    if (type && type !== 'ALL') params.push(`type=${encodeURIComponent(type)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/inventory/transactions${qs}`);
  }

  async createWarehouseTransaction(txn) {
    return this._request('POST', '/inventory/transactions', txn);
  }

  async getWarehouseDamages(type = null, search = null) {
    const params = [];
    if (type && type !== 'ALL') params.push(`type=${encodeURIComponent(type)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/inventory/damages${qs}`);
  }

  async createWarehouseDamage(dmg) {
    return this._request('POST', '/inventory/damages', dmg);
  }

  // ──────────────────── Operations & Order Execution ────────────────────────
  async getOrderExecutions(status = null, search = null) {
    const params = [];
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/operations/executions${qs}`);
  }

  async createOrderExecution(execution) {
    return this._request('POST', '/operations/executions', execution);
  }

  async getDocumentSubmissions(status = null, search = null) {
    const params = [];
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/operations/documents${qs}`);
  }

  async createDocumentSubmission(doc) {
    return this._request('POST', '/operations/documents', doc);
  }

  async getDeliveryClaims(status = null, search = null) {
    const params = [];
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/operations/claims${qs}`);
  }

  async createDeliveryClaim(claim) {
    return this._request('POST', '/operations/claims', claim);
  }

  // ──────────────────── Commercial Finance & Debit/Credit Notes ─────────────
  async getDebitCreditNotes(type = null, partyType = null, search = null) {
    const params = [];
    if (type && type !== 'ALL') params.push(`type=${encodeURIComponent(type)}`);
    if (partyType && partyType !== 'ALL') params.push(`party_type=${encodeURIComponent(partyType)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/finance/notes${qs}`);
  }

  async createDebitCreditNote(note) {
    return this._request('POST', '/finance/notes', note);
  }

  async getBuyerAgingReport() {
    return this._request('GET', '/finance/buyer-aging');
  }

  // ──────────────────── Full System Masters Suite (Live System) ─────────────
  async getCompanyProfiles() {
    return this._request('GET', '/admin/company-profiles');
  }
  async createCompanyProfile(profile) {
    return this._request('POST', '/admin/company-profiles', profile);
  }

  async getBranches() {
    return this._request('GET', '/admin/branches');
  }
  async createBranch(branch) {
    return this._request('POST', '/admin/branches', branch);
  }

  async getMasterWarehouses() {
    return this._request('GET', '/admin/master-warehouses');
  }
  async createMasterWarehouse(wh) {
    return this._request('POST', '/admin/master-warehouses', wh);
  }

  async getMasterLocations() {
    return this._request('GET', '/admin/master-locations');
  }
  async createMasterLocation(loc) {
    return this._request('POST', '/admin/master-locations', loc);
  }

  async getExpenseCategories() {
    return this._request('GET', '/admin/expense-categories');
  }
  async createExpenseCategory(cat) {
    return this._request('POST', '/admin/expense-categories', cat);
  }

  async getVendors() {
    return this._request('GET', '/admin/vendors');
  }
  async createVendor(vendor) {
    return this._request('POST', '/admin/vendors', vendor);
  }

  async getGlobalSettings() {
    return this._request('GET', '/admin/settings');
  }
  async createGlobalSetting(setting) {
    return this._request('POST', '/admin/settings', setting);
  }

  async getCommonPages() {
    return this._request('GET', '/admin/common-pages');
  }
  async createCommonPage(page) {
    return this._request('POST', '/admin/common-pages', page);
  }


  async getTransporters() {
    return this._request('GET', '/admin/transporters');
  }
  async createTransporter(transporter) {
    return this._request('POST', '/admin/transporters', transporter);
  }
  async deleteTransporter(id) {
    return this._request('DELETE', `/admin/transporters/${id}`);
  }

  async getCountries() {
    return this._request('GET', '/admin/countries');
  }
  async createCountry(country) {
    return this._request('POST', '/admin/countries', country);
  }
  async deleteCountry(id) {
    return this._request('DELETE', `/admin/countries/${id}`);
  }

  async getAccessLogs() {
    return this._request('GET', '/admin/access-logs');
  }

  // ──────────────────── Proforma Invoices ────────────────────
  async getProformaInvoices(status = null, search = null) {
    const params = [];
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/proforma-invoices${qs}`);
  }

  async getProformaInvoice(id) {
    return this._request('GET', `/proforma-invoices/${id}`);
  }

  async createProformaInvoice(data) {
    return this._request('POST', '/proforma-invoices', data);
  }

  async updateProformaInvoice(id, updates) {
    return this._request('PUT', `/proforma-invoices/${id}`, updates);
  }

  async updatePIStatus(id, status) {
    return this._request('PATCH', `/proforma-invoices/${id}/status?status=${encodeURIComponent(status)}`);
  }

  async deleteProformaInvoice(id) {
    return this._request('DELETE', `/proforma-invoices/${id}`);
  }

  // ──────────────────── Transactions & Ledgers ────────────────────
  async getTransactionsLedger(ledger_type = null, search = null, status = null) {
    const params = [];
    if (ledger_type && ledger_type !== 'ALL') params.push(`ledger_type=${encodeURIComponent(ledger_type)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/transactions/ledger${qs}`);
  }

  async createLedgerEntry(entry) {
    return this._request('POST', '/transactions/ledger', entry);
  }

  async updateLedgerStatus(id, status) {
    return this._request('PATCH', `/transactions/ledger/${id}/status?status=${encodeURIComponent(status)}`);
  }

  // ──────────────────── Accounts & Payments ────────────────────
  async getAccountsPayments(type = null, direction = null, status = null, search = null) {
    const params = [];
    if (type && type !== 'ALL') params.push(`type=${encodeURIComponent(type)}`);
    if (direction && direction !== 'ALL') params.push(`direction=${encodeURIComponent(direction)}`);
    if (status && status !== 'ALL') params.push(`status=${encodeURIComponent(status)}`);
    if (search) params.push(`search=${encodeURIComponent(search)}`);
    const qs = params.length ? '?' + params.join('&') : '';
    return this._request('GET', `/accounts/payments${qs}`);
  }

  async createAccountPayment(payment) {
    return this._request('POST', '/accounts/payments', payment);
  }

  async updatePaymentStatus(id, status) {
    return this._request('PATCH', `/accounts/payments/${id}/status?status=${encodeURIComponent(status)}`);
  }

  // ──────────────────── Currencies & Auto-Sync FX ────────────────────
  async getCurrencies(includeInactive = false) {
    return this._request('GET', `/currencies${includeInactive ? '?include_inactive=true' : ''}`);
  }

  async upsertCurrency(payload) {
    return this._requestWithDetail('POST', '/currencies', payload);
  }

  async updateCurrency(code, payload) {
    return this._requestWithDetail('PUT', `/currencies/${encodeURIComponent(code)}`, payload);
  }

  async getExchangeRates(limit = 100) {
    return this._request('GET', `/currencies/rates?limit=${encodeURIComponent(limit)}`);
  }

  async setExchangeRate(payload) {
    return this._requestWithDetail('POST', '/currencies/rates', payload);
  }

  async syncExchangeRates(baseCurrency = null) {
    const qs = baseCurrency ? `?base_currency=${encodeURIComponent(baseCurrency)}` : '';
    return this._requestWithDetail('POST', `/currencies/sync${qs}`);
  }

  // ──────────────────── Settings & Branding Studio ────────────────────
  async getPublicBranding() {
    return this._request('GET', '/studio/branding');
  }

  async getStudioSettings() {
    return this._request('GET', '/studio/settings');
  }

  async updateStudioSettings(updates) {
    return this._requestWithDetail('PUT', '/studio/settings', { updates });
  }

  async uploadBrandingAsset(kind, file) {
    try {
      const formData = new FormData();
      formData.append('file', file);
      const headers = {};
      if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
      const res = await fetch(`${this.baseUrl}/studio/upload/${encodeURIComponent(kind)}`, {
        method: 'POST',
        headers,
        body: formData,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        return { ok: false, error: json?.detail || json?.message || `HTTP ${res.status}` };
      }
      return { ok: true, data: json?.data ?? json };
    } catch (err) {
      return { ok: false, error: err?.message || 'Upload failed' };
    }
  }

  async getNextDocumentNumber(docType) {
    return this._request('GET', `/studio/next-number/${encodeURIComponent(docType)}`);
  }

  // ──────────────────── Real Downloadable PDFs (ReportLab) ────────────────────
  async downloadPdf(path, fallbackFilename = 'document.pdf') {
    try {
      const headers = {};
      if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
      const res = await fetch(`${this.baseUrl}${path}`, { headers });
      if (!res.ok) {
        const errBody = await res.json().catch(() => null);
        return { ok: false, error: errBody?.detail || `PDF failed (HTTP ${res.status})` };
      }
      const disp = res.headers.get('Content-Disposition') || '';
      const match = disp.match(/filename="?([^"]+)"?/i);
      const filename = match ? match[1] : fallbackFilename;
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      return { ok: true, filename };
    } catch (err) {
      return { ok: false, error: err?.message || 'PDF download failed' };
    }
  }

  // ── Procurement Extras: Supplier PIs & Production Plans ──
  async getSupplierPIs() {
    const res = await this._request('GET', '/procurement/supplier-pis');
    return Array.isArray(res) ? res : [];
  }
  async createSupplierPI(payload) {
    return (await this._request('POST', '/procurement/supplier-pis', payload)) || null;
  }
  async updateSupplierPI(id, payload) {
    return (await this._request('PATCH', `/procurement/supplier-pis/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteSupplierPI(id) {
    const res = await this._request('DELETE', `/procurement/supplier-pis/${encodeURIComponent(id)}`);
    return Boolean(res);
  }
  async getProductionPlans() {
    const res = await this._request('GET', '/procurement/production-plans');
    return Array.isArray(res) ? res : [];
  }
  async createProductionPlan(payload) {
    return (await this._request('POST', '/procurement/production-plans', payload)) || null;
  }
  async updateProductionPlan(id, payload) {
    return (await this._request('PATCH', `/procurement/production-plans/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteProductionPlan(id) {
    const res = await this._request('DELETE', `/procurement/production-plans/${encodeURIComponent(id)}`);
    return Boolean(res);
  }

  // ── Operations Extras: Loading Slips & Driver Entries ──
  async getLoadingSlips(search = '') {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    const res = await this._request('GET', `/operations/loading-slips${qs}`);
    return Array.isArray(res) ? res : [];
  }
  async createLoadingSlip(payload) {
    return (await this._request('POST', '/operations/loading-slips', payload)) || null;
  }
  async updateLoadingSlip(id, payload) {
    return (await this._request('PUT', `/operations/loading-slips/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteLoadingSlip(id) {
    const res = await this._request('DELETE', `/operations/loading-slips/${encodeURIComponent(id)}`);
    return Boolean(res);
  }
  async getDriverEntries(status = 'ALL', search = '') {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.set('status', status);
    if (search) params.set('search', search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    const res = await this._request('GET', `/operations/driver-entries${qs}`);
    return Array.isArray(res) ? res : [];
  }
  async createDriverEntry(payload) {
    return (await this._request('POST', '/operations/driver-entries', payload)) || null;
  }
  async updateDriverEntry(id, payload) {
    return (await this._request('PATCH', `/operations/driver-entries/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteDriverEntry(id) {
    const res = await this._request('DELETE', `/operations/driver-entries/${encodeURIComponent(id)}`);
    return Boolean(res);
  }

  // ── Reports Extras: Client Audits ──
  async getClientAudits() {
    const res = await this._request('GET', '/reports/client-audits');
    return Array.isArray(res) ? res : [];
  }
  async createClientAudit(payload) {
    return (await this._request('POST', '/reports/client-audits', payload)) || null;
  }
  async deleteClientAudit(id) {
    const res = await this._request('DELETE', `/reports/client-audits/${encodeURIComponent(id)}`);
    return Boolean(res);
  }

  // ── Generic Admin Master CRUD ──
  async createAdminMaster(resource, payload) {
    return (await this._request('POST', `/admin/${resource}`, payload)) || null;
  }
  async updateAdminMaster(resource, id, payload) {
    return (await this._request('PUT', `/admin/${resource}/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteAdminMaster(resource, id) {
    const res = await this._request('DELETE', `/admin/${resource}/${encodeURIComponent(id)}`);
    return Boolean(res);
  }

  // ── Documentation & SOP Center ──
  async getDocsList() {
    const res = await this._request('GET', '/docs');
    return res && typeof res === 'object' ? res : { sections: [], documents: [] };
  }
  async getDocContent(path) {
    return (await this._request('GET', `/docs/content?path=${encodeURIComponent(path)}`)) || null;
  }
  async searchDocs(query) {
    const res = await this._request('GET', `/docs/search?q=${encodeURIComponent(query)}`);
    return Array.isArray(res) ? res : [];
  }
  async downloadDoc(path, fallbackFilename = 'document.md') {
    try {
      const headers = {};
      if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
      const res = await fetch(`${this.baseUrl}/docs/download?path=${encodeURIComponent(path)}`, { headers });
      if (!res.ok) return { ok: false, error: `Download failed (HTTP ${res.status})` };
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallbackFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'Download failed' };
    }
  }
  async getEnhancementPlans() {
    const res = await this._request('GET', '/docs/enhancements');
    return Array.isArray(res) ? res : [];
  }
  async createEnhancementPlan(payload) {
    return this._request('POST', '/docs/enhancements', payload);
  }
  async updateEnhancementPlan(id, payload) {
    return this._request('PATCH', `/docs/enhancements/${encodeURIComponent(id)}`, payload);
  }
  async deleteEnhancementPlan(id) {
    return this._request('DELETE', `/docs/enhancements/${encodeURIComponent(id)}`);
  }

  // ── Global Search & Linked Document Map ──
  async globalSearch(query) {
    const res = await this._request('GET', `/search?q=${encodeURIComponent(query)}`);
    return Array.isArray(res) ? res : [];
  }
  async getLinkedDocs(entityType, entityId) {
    const res = await this._request('GET', `/links?entity_type=${encodeURIComponent(entityType)}&entity_id=${encodeURIComponent(entityId)}`);
    return Array.isArray(res) ? res : [];
  }

  // ── File Attachments ──
  async listAttachments(entityType, entityId) {
    const res = await this._request('GET', `/attachments?entity_type=${encodeURIComponent(entityType)}&entity_id=${encodeURIComponent(entityId)}`);
    return Array.isArray(res) ? res : [];
  }
  async uploadAttachment(entityType, entityId, file) {
    try {
      const formData = new FormData();
      formData.append('entity_type', entityType);
      formData.append('entity_id', entityId);
      formData.append('file', file);
      const headers = {};
      if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
      const res = await fetch(`${this.baseUrl}/attachments`, { method: 'POST', headers, body: formData });
      const json = await res.json().catch(() => null);
      if (!res.ok) return { ok: false, error: json?.detail || `Upload failed (HTTP ${res.status})` };
      return { ok: true, data: json?.data || json };
    } catch (err) {
      return { ok: false, error: err?.message || 'Upload failed' };
    }
  }
  async downloadAttachment(id, fallbackFilename = 'attachment') {
    try {
      const headers = {};
      if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
      const res = await fetch(`${this.baseUrl}/attachments/${encodeURIComponent(id)}/download`, { headers });
      if (!res.ok) return { ok: false, error: `Download failed (HTTP ${res.status})` };
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallbackFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err?.message || 'Download failed' };
    }
  }
  async deleteAttachment(id) {
    const res = await this._request('DELETE', `/attachments/${encodeURIComponent(id)}`);
    return Boolean(res);
  }

  // ── Phase 2: No-Code Platform Studio (Taxes, Custom Fields, Workflows) ──
  async listTaxes(activeOnly = false) {
    const res = await this._request('GET', `/platform/taxes${activeOnly ? '?active_only=true' : ''}`);
    return Array.isArray(res) ? res : [];
  }
  async createTax(payload) {
    return (await this._request('POST', '/platform/taxes', payload)) || null;
  }
  async updateTax(id, payload) {
    return (await this._request('PUT', `/platform/taxes/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteTax(id) {
    return Boolean(await this._request('DELETE', `/platform/taxes/${encodeURIComponent(id)}`));
  }
  async calculateTax(payload) {
    return (await this._request('POST', '/platform/taxes/calculate', payload)) || null;
  }
  async listCustomFields(entityType = '') {
    const qs = entityType ? `?entity_type=${encodeURIComponent(entityType)}` : '';
    const res = await this._request('GET', `/platform/custom-fields${qs}`);
    return Array.isArray(res) ? res : [];
  }
  async createCustomField(payload) {
    return (await this._request('POST', '/platform/custom-fields', payload)) || null;
  }
  async updateCustomField(id, payload) {
    return (await this._request('PUT', `/platform/custom-fields/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteCustomField(id) {
    return Boolean(await this._request('DELETE', `/platform/custom-fields/${encodeURIComponent(id)}`));
  }
  async getCustomValues(entityType, entityId) {
    const res = await this._request('GET', `/platform/custom-values/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`);
    return res && typeof res === 'object' ? res : {};
  }
  async saveCustomValues(entityType, entityId, values) {
    return (await this._request('PUT', `/platform/custom-values/${encodeURIComponent(entityType)}/${encodeURIComponent(entityId)}`, values)) || null;
  }
  async listWorkflows(entityType = '') {
    const qs = entityType ? `?entity_type=${encodeURIComponent(entityType)}` : '';
    const res = await this._request('GET', `/platform/workflows${qs}`);
    return Array.isArray(res) ? res : [];
  }
  async createWorkflow(payload) {
    return (await this._request('POST', '/platform/workflows', payload)) || null;
  }
  async updateWorkflow(id, payload) {
    return (await this._request('PUT', `/platform/workflows/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteWorkflow(id) {
    return Boolean(await this._request('DELETE', `/platform/workflows/${encodeURIComponent(id)}`));
  }
  async evaluateWorkflow(payload) {
    return (await this._request('POST', '/platform/workflows/evaluate', payload)) || null;
  }
  async listPendingApprovals() {
    const res = await this._request('GET', '/platform/pending-approvals');
    return Array.isArray(res) ? res : [];
  }

  // ── Phase 3: Enterprise Financial & Trade Controls ──
  async getPeriodLock() {
    return (await this._request('GET', '/enterprise/period-lock')) || { lock_date: null, reason: '' };
  }
  async setPeriodLock(payload) {
    return (await this._request('PUT', '/enterprise/period-lock', payload)) || null;
  }
  async computeFxGainLoss(payload) {
    return (await this._request('POST', '/enterprise/fx-gain-loss', payload)) || null;
  }
  async getThreeWayMatch() {
    const res = await this._request('GET', '/enterprise/three-way-match');
    return Array.isArray(res) ? res : [];
  }
  async listLandedCosts() {
    const res = await this._request('GET', '/enterprise/landed-costs');
    return Array.isArray(res) ? res : [];
  }
  async createLandedCost(payload) {
    return (await this._request('POST', '/enterprise/landed-costs', payload)) || null;
  }
  async deleteLandedCost(id) {
    return Boolean(await this._request('DELETE', `/enterprise/landed-costs/${encodeURIComponent(id)}`));
  }
  async getShipmentMargin() {
    return (await this._request('GET', '/enterprise/shipment-margin')) || { rows: [], baseCurrency: 'USD' };
  }
  async listBatches() {
    const res = await this._request('GET', '/enterprise/batches');
    return Array.isArray(res) ? res : [];
  }
  async createBatch(payload) {
    return (await this._request('POST', '/enterprise/batches', payload)) || null;
  }
  async updateBatch(id, payload) {
    return (await this._request('PATCH', `/enterprise/batches/${encodeURIComponent(id)}`, payload)) || null;
  }
  async deleteBatch(id) {
    return Boolean(await this._request('DELETE', `/enterprise/batches/${encodeURIComponent(id)}`));
  }
  async listReconciliation() {
    const res = await this._request('GET', '/enterprise/reconciliation');
    return Array.isArray(res) ? res : [];
  }
  async importBankStatement(lines) {
    return (await this._request('POST', '/enterprise/reconciliation/import', { lines })) || null;
  }
  async updateReconciliationMatch(id, payload) {
    return (await this._request('PATCH', `/enterprise/reconciliation/${encodeURIComponent(id)}/match`, payload)) || null;
  }
  async deleteReconciliation(id) {
    return Boolean(await this._request('DELETE', `/enterprise/reconciliation/${encodeURIComponent(id)}`));
  }

  // ── Low-Code Platform App Builder (Entities, Variants, Layouts, Workflows, Buttons, Revisions) ──
  async listBuilderEntities(includeHidden = false) {
    const res = await this._request('GET', `/builder/entities${includeHidden ? '?include_hidden=true' : ''}`);
    return Array.isArray(res) ? res : [];
  }
  async restoreBuilderEntity(entityKey) {
    return (await this._request('POST', `/builder/entities/${encodeURIComponent(entityKey)}/restore`)) || null;
  }
  async listPublishedApps() {
    const res = await this._request('GET', '/builder/published-apps');
    return Array.isArray(res) ? res : [];
  }
  async getRuntimeSchema(entityKey, variant = 'default') {
    return (await this._request('GET', `/builder/runtime-schema/${encodeURIComponent(entityKey)}?variant=${encodeURIComponent(variant)}`)) || null;
  }
  async updateBuilderEntity(entityKey, payload) {
    return (await this._request('PATCH', `/builder/entities/${encodeURIComponent(entityKey)}`, payload)) || null;
  }
  async createBuilderEntity(payload) {
    return (await this._request('POST', '/builder/entities', payload)) || null;
  }
  async deleteBuilderEntity(entityKey) {
    return Boolean(await this._request('DELETE', `/builder/entities/${encodeURIComponent(entityKey)}`));
  }
  async listBuilderVariants() {
    const res = await this._request('GET', '/builder/variants');
    return Array.isArray(res) ? res : [];
  }
  async createBuilderVariant(payload) {
    return (await this._request('POST', '/builder/variants', payload)) || null;
  }
  async deleteBuilderVariant(variantKey) {
    return Boolean(await this._request('DELETE', `/builder/variants/${encodeURIComponent(variantKey)}`));
  }
  async getBuilderSchema(entityKey, variant = 'default') {
    return (await this._request('GET', `/builder/schema/${encodeURIComponent(entityKey)}?variant=${encodeURIComponent(variant)}`)) || null;
  }
  async saveBuilderLayout(entityKey, payload) {
    return (await this._request('PUT', `/builder/layouts/${encodeURIComponent(entityKey)}`, payload)) || null;
  }
  async saveBuilderWorkflow(entityKey, payload) {
    return (await this._request('PUT', `/builder/workflows/${encodeURIComponent(entityKey)}`, payload)) || null;
  }
  async createBuilderAction(payload) {
    return (await this._request('POST', '/builder/actions', payload)) || null;
  }
  async updateBuilderAction(actionId, payload) {
    return (await this._request('PUT', `/builder/actions/${encodeURIComponent(actionId)}`, payload)) || null;
  }
  async deleteBuilderAction(actionId) {
    return Boolean(await this._request('DELETE', `/builder/actions/${encodeURIComponent(actionId)}`));
  }
  async listBuilderRevisions(targetKey = '') {
    const qs = targetKey ? `?target_key=${encodeURIComponent(targetKey)}` : '';
    const res = await this._request('GET', `/builder/revisions${qs}`);
    return Array.isArray(res) ? res : [];
  }
  async rollbackBuilderRevision(revId) {
    return (await this._request('POST', `/builder/revisions/${encodeURIComponent(revId)}/rollback`)) || null;
  }
  async exportBuilderBundle() {
    return (await this._request('GET', '/builder/export-bundle')) || null;
  }
  async importBuilderBundle(payload) {
    return (await this._request('POST', '/builder/import-bundle', payload)) || null;
  }
  async listBuilderRecords(entityKey) {
    const res = await this._request('GET', `/builder/records/${encodeURIComponent(entityKey)}`);
    return Array.isArray(res) ? res : [];
  }
  async createBuilderRecord(entityKey, payload) {
    return (await this._request('POST', `/builder/records/${encodeURIComponent(entityKey)}`, payload)) || null;
  }
  async updateBuilderRecord(entityKey, recordId, payload) {
    return (await this._request('PUT', `/builder/records/${encodeURIComponent(entityKey)}/${encodeURIComponent(recordId)}`, payload)) || null;
  }
  async deleteBuilderRecord(entityKey, recordId) {
    return Boolean(await this._request('DELETE', `/builder/records/${encodeURIComponent(entityKey)}/${encodeURIComponent(recordId)}`));
  }
  async executeBuilderAction(entityKey, recordId, actionId) {
    return (await this._request('POST', `/builder/execute/${encodeURIComponent(entityKey)}/${encodeURIComponent(recordId)}/${encodeURIComponent(actionId)}`)) || null;
  }
  async listBuilderLookupSources() {
    const res = await this._request('GET', '/builder/lookup-sources');
    return Array.isArray(res) ? res : [];
  }
  async fetchBuilderLookup(source, q = '', limit = 100) {
    const qs = `?q=${encodeURIComponent(q)}&limit=${encodeURIComponent(limit)}`;
    const res = await this._request('GET', `/builder/lookups/${encodeURIComponent(source)}${qs}`);
    return Array.isArray(res) ? res : [];
  }

  // ──────────────────── Customs Clearance (6-Stage SAP/Odoo Workflow) ────────────────────
  async getCustomsClearances(params = {}) {
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'ALL') qs.set(k, String(v));
    });
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return this._request('GET', `/customs-clearance${suffix}`);
  }
  async getCustomsSourceOptions() {
    return this._request('GET', '/customs-clearance/source-options');
  }
  async getCustomsClearanceDetail(id) {
    return this._request('GET', `/customs-clearance/${encodeURIComponent(id)}`);
  }
  async createCustomsClearance(payload) {
    return this._requestWithDetail('POST', '/customs-clearance', payload);
  }
  async updateCustomsClearance(id, updates) {
    return this._requestWithDetail('PATCH', `/customs-clearance/${encodeURIComponent(id)}`, updates);
  }
  async transitionCustomsStage(id, targetStage, note = '', overrideHold = false) {
    return this._requestWithDetail('POST', `/customs-clearance/${encodeURIComponent(id)}/transition`, {
      target_stage: targetStage,
      note,
      override_hold: overrideHold,
    });
  }
  async toggleCustomsHold(id, payload) {
    return this._requestWithDetail('POST', `/customs-clearance/${encodeURIComponent(id)}/hold`, payload);
  }
  async updateCustomsDocument(id, docId, payload) {
    return this._requestWithDetail(
      'PATCH',
      `/customs-clearance/${encodeURIComponent(id)}/documents/${encodeURIComponent(docId)}`,
      payload
    );
  }
  async deleteCustomsClearance(id) {
    return this._requestWithDetail('DELETE', `/customs-clearance/${encodeURIComponent(id)}`);
  }

}

// Singleton instance
const api = new ApiService(BASE_URL);
export default api;
