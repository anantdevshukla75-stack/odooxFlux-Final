import { api } from './apiClient'

export const invoiceApi = {
  listInvoices: (params) => api.get('/invoices', { params }),
  getInvoice: (invoiceId) => api.get(`/invoices/${invoiceId}`),
  createInvoice: (payload) => api.post('/invoices', payload),
  issueInvoice: (invoiceId) => api.post(`/invoices/${invoiceId}/issue`, {}),
  recordPayment: (invoiceId, payload) =>
    api.post(`/invoices/${invoiceId}/payments`, payload),
  listPayments: (params) => api.get('/payments', { params }),
  logReminder: (invoiceId, payload) =>
    api.post(`/invoices/${invoiceId}/reminders`, payload),
}
