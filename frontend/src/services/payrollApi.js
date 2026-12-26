import { api } from './apiClient'

/**
 * Operator Pay & Subsidy Claims API module.
 * Contracts verified against backend/app/api/v1/endpoints/payroll.py
 * and backend/app/schemas/payroll.py.
 */
export const payrollApi = {
  // Operator Pay
  listOperatorPay: (params) => api.get('/operator-pay', { params }),
  calculateOperatorPay: (payload) => api.post('/operator-pay/calculate', payload),
  approveOperatorPay: (recordId) => api.post(`/operator-pay/${recordId}/approve`),
  markOperatorPayPaid: (recordId) => api.post(`/operator-pay/${recordId}/mark-paid`),

  // Subsidy Claims (expected_amount is always server-computed — never send it)
  listSubsidyClaims: (params) => api.get('/subsidy-claims', { params }),
  createSubsidyClaim: (payload) => {
    const safePayload = { ...payload }
    delete safePayload.expected_amount
    return api.post('/subsidy-claims', safePayload)
  },
  updateSubsidyClaim: (claimId, payload) => {
    const safePayload = { ...payload }
    delete safePayload.expected_amount
    return api.patch(`/subsidy-claims/${claimId}`, safePayload)
  },
}
