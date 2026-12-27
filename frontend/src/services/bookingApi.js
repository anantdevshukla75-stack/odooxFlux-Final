import { api } from './apiClient'

export const bookingApi = {
  listBookings: (params) => api.get('/bookings', { params }),
  getBooking: (bookingId) => api.get(`/bookings/${bookingId}`),
  createBooking: (payload) => api.post('/bookings', payload),
  updateBooking: (bookingId, payload) => api.patch(`/bookings/${bookingId}`, payload),
  confirmBooking: (bookingId, payload = {}) =>
    api.post(`/bookings/${bookingId}/confirm`, payload),
  cancelBooking: (bookingId, payload) =>
    api.post(`/bookings/${bookingId}/cancel`, payload),
  rejectBooking: (bookingId, payload) =>
    api.post(`/bookings/${bookingId}/reject`, payload),

  getQueue: (params) => api.get('/booking-queue', { params }),

  /**
   * Reserved blocks for the schedule calendar (GET /assignments).
   * Blocks OVERLAP the window, including ones straddling the edges.
   */
  listAssignments: (params) => api.get('/assignments', { params }),

  getAvailability: (params) => api.get('/availability', { params }),
  suggestSlots: (params) => api.get('/availability/slots', { params }),
  allocateBooking: (bookingId, payload) =>
    api.post(`/bookings/${bookingId}/allocate`, payload),
  rescheduleAssignment: (assignmentId, payload) =>
    api.post(`/assignments/${assignmentId}/reschedule`, payload),
  cancelAssignment: (assignmentId, payload = {}) =>
    api.post(`/assignments/${assignmentId}/cancel`, payload),
}
