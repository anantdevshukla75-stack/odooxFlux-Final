import { api } from './apiClient'

export const authApi = {
  login: ({ phone, password }) =>
    api.post('/auth/login', { phone, password }, { auth: false }),
  me: () => api.get('/auth/me'),
  logout: () => api.post('/auth/logout', {}),
}
