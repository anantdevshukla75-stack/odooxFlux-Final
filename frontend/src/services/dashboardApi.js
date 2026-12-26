import { api } from './apiClient'

export const dashboardApi = {
  getSummary: (params) => api.get('/dashboard/summary', { params }),
  getVillageDues: (params) => api.get('/reports/village-dues', { params }),
  getMachinePerformance: (params) =>
    api.get('/reports/machine-performance', { params }),
  getRevenueReport: (params) => api.get('/reports/revenue', { params }),
  getBookingOperationsReport: (params) =>
    api.get('/reports/booking-operations', { params }),
  getOperatorHoursReport: (params) =>
    api.get('/reports/operator-hours', { params }),
}
