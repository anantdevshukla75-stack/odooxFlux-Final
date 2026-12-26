import { api } from './apiClient'

export const jobApi = {
  listJobs: (params) => api.get('/jobs', { params }),
  getJob: (jobId) => api.get(`/jobs/${jobId}`),
  startJob: (assignmentId, payload = {}) =>
    api.post(`/assignments/${assignmentId}/start-job`, payload),
  updateExecution: (jobId, payload) => api.patch(`/jobs/${jobId}/execution`, payload),
  uploadCompletionPhoto: (jobId, formData) =>
    api.upload(`/jobs/${jobId}/completion-photo`, formData),
  confirmByFarmer: (jobId, payload) =>
    api.post(`/jobs/${jobId}/farmer-confirmation`, payload),
  completeJob: (jobId, payload = {}) => api.post(`/jobs/${jobId}/complete`, payload),
}
