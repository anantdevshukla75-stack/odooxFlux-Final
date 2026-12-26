import { api } from './apiClient'

/**
 * Maintenance & Breakdown Management API module.
 * Contracts verified against backend/app/api/v1/endpoints/maintenance.py
 * and backend/app/schemas/maintenance.py.
 */
export const maintenanceApi = {
  listMaintenance: (params) => api.get('/maintenance', { params }),
  recordMaintenance: (machineId, payload) =>
    api.post(`/machines/${machineId}/maintenance`, payload),

  listBreakdowns: (params) => api.get('/breakdowns', { params }),
  reportBreakdown: (payload) => api.post('/breakdowns', payload),
  updateBreakdown: (breakdownId, payload) =>
    api.patch(`/breakdowns/${breakdownId}`, payload),

  recordPartUsed: (breakdownId, payload) =>
    api.post(`/breakdowns/${breakdownId}/parts-used`, payload),
}
