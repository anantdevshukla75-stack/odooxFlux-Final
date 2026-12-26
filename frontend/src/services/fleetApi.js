import { api } from './apiClient'

export const fleetApi = {
  listServices: (params) => api.get('/rental-services', { params }),
  createService: (payload) => api.post('/rental-services', payload),
  updateService: (serviceId, payload) =>
    api.patch(`/rental-services/${serviceId}`, payload),

  listMachines: (params) => api.get('/machines', { params }),
  getMachine: (machineId) => api.get(`/machines/${machineId}`),
  createMachine: (payload) => api.post('/machines', payload),
  updateMachine: (machineId, payload) => api.patch(`/machines/${machineId}`, payload),

  listOperators: (params) => api.get('/operators', { params }),
  createOperator: (payload) => api.post('/operators', payload),
  updateOperator: (operatorId, payload) =>
    api.patch(`/operators/${operatorId}`, payload),
}
