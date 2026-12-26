import { api } from './apiClient'

/**
 * Diesel Logging & Machine Running Costs API module.
 * Contracts verified against backend/app/api/v1/endpoints/diesel.py & schemas/diesel.py.
 */
export const dieselApi = {
  listDieselLogs: (params) => api.get('/diesel-logs', { params }),

  /**
   * recorded_by_user_id is set server-side from the JWT token.
   */
  createDieselLog: (payload) => {
    const safePayload = { ...payload }
    delete safePayload.recorded_by_user_id
    return api.post('/diesel-logs', safePayload)
  },

  getMachineCosts: (machineId, params) =>
    api.get(`/machines/${machineId}/costs`, { params }),
}
