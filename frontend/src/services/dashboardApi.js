import { api } from './apiClient'

export const dashboardApi = {
  getSummary: (params) => api.get('/dashboard/summary', { params }),
  getVillageDues: (params) => api.get('/reports/village-dues', { params }),
  getMachinePerformance: (params) =>
    api.get('/reports/machine-performance', { params }),
}
