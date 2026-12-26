import { api } from './apiClient'

/**
 * Small Tools & Security Deposit Rental API module.
 * Contracts verified against backend/app/api/v1/endpoints/tools.py & schemas/tool.py.
 */
export const toolApi = {
  listTools: (params) => api.get('/tools', { params }),
  createTool: (payload) => api.post('/tools', payload),

  /**
   * asset_code is immutable on the backend and must never be sent in PATCH.
   */
  updateTool: (toolId, payload) => {
    const safePayload = { ...payload }
    delete safePayload.asset_code
    return api.patch(`/tools/${toolId}`, safePayload)
  },

  listRentals: (params) => api.get('/tool-rentals', { params }),
  getRental: (rentalId) => api.get(`/tool-rentals/${rentalId}`),
  issueTool: (payload) => api.post('/tool-rentals', payload),

  /**
   * Backend authoritatively computes late_days, late_charge, and refund_due.
   * Never send a client-calculated late_charge.
   */
  returnTool: (rentalId, payload) => {
    const safePayload = { ...payload }
    delete safePayload.late_charge
    return api.post(`/tool-rentals/${rentalId}/return`, safePayload)
  },

  refundRental: (rentalId, payload = {}) =>
    api.post(`/tool-rentals/${rentalId}/refund`, payload),
}
