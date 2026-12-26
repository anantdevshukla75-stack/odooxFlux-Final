import { api } from './apiClient'

/**
 * Spare-Parts Inventory API module.
 * Contracts verified against backend/app/api/v1/endpoints/maintenance.py
 * and backend/app/schemas/maintenance.py.
 */
export const sparePartsApi = {
  listSpareParts: (params) => api.get('/spare-parts', { params }),
  createSparePart: (payload) => api.post('/spare-parts', payload),
}
