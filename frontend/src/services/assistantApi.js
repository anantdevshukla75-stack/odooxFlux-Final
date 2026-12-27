import { api } from './apiClient'

/**
 * Dharti AI Assistant API module.
 * Reuses the existing authenticated Axios client (Bearer JWT + normalized errors).
 * Never calls Groq directly and never holds API keys on the frontend.
 */
export const assistantApi = {
  getHealth: () => api.get('/assistant/health'),

  sendMessage: ({ transcript, language_hint = 'auto', history = [] }) =>
    api.post('/assistant/message', {
      transcript,
      language_hint,
      history,
    }),

  confirmProposal: (confirmationToken) =>
    api.post('/assistant/confirm', {
      confirmation_token: confirmationToken,
    }),

  rejectProposal: (confirmationToken, reason = null) =>
    api.post('/assistant/reject', {
      confirmation_token: confirmationToken,
      reason: reason || null,
    }),
}
