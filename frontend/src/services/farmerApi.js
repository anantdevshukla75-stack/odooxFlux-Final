import { api } from './apiClient'

export const farmerApi = {
  listVillages: (params) => api.get('/villages', { params }),
  createVillage: (payload) => api.post('/villages', payload),

  listFarmers: (params) => api.get('/farmers', { params }),
  getFarmer: (farmerId) => api.get(`/farmers/${farmerId}`),
  createFarmer: (payload) => api.post('/farmers', payload),
  updateFarmer: (farmerId, payload) => api.patch(`/farmers/${farmerId}`, payload),

  listFarmerFields: (farmerId) => api.get(`/farmers/${farmerId}/fields`),
  createField: (farmerId, payload) => api.post(`/farmers/${farmerId}/fields`, payload),
  updateField: (fieldId, payload) => api.patch(`/fields/${fieldId}`, payload),
}
