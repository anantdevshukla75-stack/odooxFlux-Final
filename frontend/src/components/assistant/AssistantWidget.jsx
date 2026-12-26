import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { assistantApi } from '../../services/assistantApi'
import { useVoiceAssistant } from '../../hooks/useVoiceAssistant'
import { Drawer } from '../ui/Drawer'
import { Button, IconButton } from '../ui/Button'
import { Badge } from '../ui/Badge'
import { Tabs } from '../ui/Tabs'
import { Textarea } from '../ui/Input'
import { AssistantActionCard } from './AssistantActionCard'
import {
  IconAlertCircle,
  IconArrowRight,
  IconInfo,
  IconMic,
  IconMicOff,
  IconSend,
  IconSparkles,
  IconVolume,
  IconVolumeOff,
  IconX,
} from '../ui/Icons'
import { cn } from '../../utils/cn'

const LANG_OPTIONS = [
  { value: 'hi-IN', label: 'हिंदी / Hinglish' },
  { value: 'en-IN', label: 'English' },
]

const SUGGESTIONS_BY_ROLE = {
  admin: [
    'Is mahine kitni bookings complete hui hain?',
    'Outstanding farmer payments kitne hain?',
    'Mujhe kal teen acre ke liye seed drill book karni hai.',
    'Machine CH-001 ka status aur diesel expense kitna hai?',
  ],
  manager: [
    'Is mahine kitni bookings complete hui hain?',
    'Outstanding farmer payments kitne hain?',
    'Mujhe kal teen acre ke liye seed drill book karni hai.',
    'Open schedule page',
  ],
  operator: [
    'Aaj mere kitne jobs pending hain?',
    'Machine CH-001 mein hydraulic problem hai.',
    'Open log diesel page',
  ],
  mechanic: [
    'Machine CH-001 mein hydraulic problem hai.',
    'Machine CH-001 ka status aur diesel expense kitna hai?',
    'Open spare parts page',
  ],
}

const STATUS_BADGE = {
  idle: { label: 'Idle', tone: 'neutral' },
  listening: { label: 'Listening', tone: 'danger' },
  processing: { label: 'Processing', tone: 'info' },
  clarifying: { label: 'Waiting for clarification', tone: 'amber' },
  confirming: { label: 'Waiting for confirmation', tone: 'amber' },
  speaking: { label: 'Speaking', tone: 'forest' },
  completed: { label: 'Completed', tone: 'forest' },
  error: { label: 'Error', tone: 'danger' },
}

let nextMsgId = 0

export function AssistantWidget() {
  const { user } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [open, setOpen] = useState(false)
  const [language, setLanguage] = useState('hi-IN')
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState([])
  const [sending, setSending] = useState(false)
  const [busyProposalId, setBusyProposalId] = useState(null)
  const [lastError, setLastError] = useState('')
  const [health, setHealth] = useState(null) // { status, configured, enabled }
  const [healthChecked, setHealthChecked] = useState(false)
  const [assistantPhase, setAssistantPhase] = useState('idle')

  const scrollEndRef = useRef(null)
  const inputRef = useRef(null)
  const prevFinalRef = useRef('')

  const voice = useVoiceAssistant(language)
  const {
    isListening,
    isSpeaking,
    finalTranscript,
    interimTranscript,
    stopListening,
    stopSpeaking,
  } = voice

  // Merge newly finalized voice segments into the editable draft
  useEffect(() => {
    if (!finalTranscript || finalTranscript === prevFinalRef.current) return
    prevFinalRef.current = finalTranscript
    setDraft(finalTranscript)
  }, [finalTranscript])

  // Check backend health once when opened (never fails/crashes the app shell)
  useEffect(() => {
    if (!open || healthChecked) return
    let active = true
    assistantApi
      .getHealth()
      .then((res) => {
        if (active) setHealth(res)
      })
      .catch(() => {
        if (active) setHealth({ status: 'unreachable', configured: false, enabled: false })
      })
      .finally(() => {
        if (active) setHealthChecked(true)
      })
    return () => {
      active = false
    }
  }, [open, healthChecked])

  // Stop active mic/TTS when drawer closes
  useEffect(() => {
    if (!open) {
      stopListening()
      stopSpeaking()
    } else {
      window.setTimeout(() => inputRef.current?.focus(), 120)
    }
  }, [open, stopListening, stopSpeaking])

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, sending])

  const effectiveStatus = isListening
    ? 'listening'
    : isSpeaking
      ? 'speaking'
      : sending
        ? 'processing'
        : assistantPhase

  const badgeMeta = STATUS_BADGE[effectiveStatus] || STATUS_BADGE.idle
  const suggestions = SUGGESTIONS_BY_ROLE[user?.role] || SUGGESTIONS_BY_ROLE.manager

  const handleSend = async (textOverride) => {
    const text = (textOverride ?? draft).trim()
    if (!text || sending) return

    if (isListening) stopListening()
    stopSpeaking()
    setLastError('')
    setSending(true)
    setAssistantPhase('processing')

    const userMsgId = `msg-${++nextMsgId}`
    setMessages((prev) => [...prev, { id: userMsgId, role: 'user', text }])
    setDraft('')
    prevFinalRef.current = ''
    voice.clearTranscript()

    const history = messages
      .slice(-8)
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.text?.trim())
      .map((m) => ({
        role: m.role,
        content: m.text.trim().slice(0, 1200),
      }))

    try {
      const res = await assistantApi.sendMessage({
        transcript: text,
        language_hint: language,
        history,
      })
      const replyId = `msg-${++nextMsgId}`
      setMessages((prev) => [
        ...prev,
        {
          id: replyId,
          role: 'assistant',
          text: res.response,
          intent: res.intent,
          language: res.language,
          entities: res.entities || {},
          missingFields: res.missing_fields || [],
          toolsUsed: res.tools_used || [],
          clarificationRequired: Boolean(res.clarification_required),
          authorized: res.authorized !== false,
          navigateTo: res.navigate_to || null,
          data: res.data || null,
          proposal: res.action_proposal || null,
          proposalOutcome: null,
        },
      ])

      if (res.clarification_required) {
        setAssistantPhase('clarifying')
      } else if (res.action_proposal) {
        setAssistantPhase('confirming')
      } else if (!res.authorized) {
        setAssistantPhase('error')
      } else {
        setAssistantPhase('completed')
      }
    } catch (err) {
      const msg = err?.message || 'Unable to reach the assistant right now.'
      setLastError(msg)
      setAssistantPhase('error')
      setDraft(text) // Preserve text so user can retry easily
      toast.error(msg, err?.code || 'Assistant Error')
    } finally {
      setSending(false)
    }
  }

  const handleConfirmProposal = async (msgId, proposal) => {
    if (!proposal?.confirmation_token || busyProposalId) return
    setBusyProposalId(proposal.proposal_id)
    setAssistantPhase('processing')
    try {
      const res = await assistantApi.confirmProposal(proposal.confirmation_token)
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                proposalOutcome: {
                  status: 'executed',
                  message: res.message,
                  navigateTo: res.navigate_to || proposal.navigate_to,
                },
              }
            : m,
        ),
      )
      setAssistantPhase('completed')
      toast.success(res.message, 'Action Confirmed')
    } catch (err) {
      const msg = err?.message || 'Could not confirm action.'
      setAssistantPhase('error')
      toast.error(msg, err?.code || 'Confirmation Failed')
    } finally {
      setBusyProposalId(null)
    }
  }

  const handleRejectProposal = async (msgId, proposal) => {
    if (!proposal?.confirmation_token || busyProposalId) return
    setBusyProposalId(proposal.proposal_id)
    try {
      const res = await assistantApi.rejectProposal(
        proposal.confirmation_token,
        'Cancelled by user',
      )
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                proposalOutcome: { status: 'rejected', message: res.message },
              }
            : m,
        ),
      )
      setAssistantPhase('idle')
      toast.info(res.message, 'Action Cancelled')
    } catch (err) {
      toast.error(err?.message || 'Could not cancel action.')
    } finally {
      setBusyProposalId(null)
    }
  }

  const handleNavigate = (path, prefillPayload = null) => {
    if (!path) return
    navigate(
      path,
      prefillPayload ? { state: { assistantPrefill: prefillPayload } } : undefined,
    )
    setOpen(false)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <>
      {/* Persistent floating assistant launcher */}
      <div className="no-print fixed right-5 bottom-20 z-40 md:bottom-6">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open AI Voice Assistant"
          title="Dharti AI Voice Assistant"
          className="btn-motion btn-elevated inline-flex h-13 w-13 cursor-pointer items-center justify-center rounded-full bg-forest-800 text-white shadow-lg hover:bg-forest-700 focus-visible:ring-2 focus-visible:ring-forest-600/50 focus-visible:ring-offset-2 focus-visible:outline-none dark:text-[#071A11]"
        >
          <IconSparkles className="h-5.5 w-5.5" />
        </button>
      </div>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Dharti Voice Assistant"
        description="Speak or type in Hindi, Hinglish, or English. Write actions always ask confirmation."
        size="md"
        footer={
          <div className="w-full space-y-2.5">
            {voice.speechError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-[11px] text-status-danger"
              >
                <IconAlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{voice.speechError}</span>
              </div>
            )}

            {isListening && interimTranscript && (
              <div className="rounded-lg border border-forest-100 bg-forest-50 px-3 py-1.5 text-xs text-forest-800">
                <span className="font-semibold">Listening:</span> {interimTranscript}
              </div>
            )}

            <div className="flex items-end gap-2">
              <div className="relative flex-1">
                <Textarea
                  ref={inputRef}
                  rows={2}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    language === 'hi-IN'
                      ? 'Bolkar ya likhkar poochhein (e.g. "Kal 3 acre seed drill book karni hai")…'
                      : 'Speak or type your request…'
                  }
                  disabled={sending}
                  className="min-h-[44px] pr-8 text-xs"
                  aria-label="Assistant message input"
                />
                {draft && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft('')
                      prevFinalRef.current = ''
                      voice.clearTranscript()
                    }}
                    aria-label="Clear transcript"
                    className="absolute top-2 right-2 cursor-pointer rounded p-1 text-charcoal-subtle hover:bg-surface-subtle hover:text-charcoal"
                  >
                    <IconX className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Explicit-action microphone button */}
              <IconButton
                label={
                  !voice.sttSupported
                    ? 'Voice input unavailable in this browser'
                    : isListening
                      ? 'Stop listening'
                      : 'Start voice input'
                }
                variant={isListening ? 'danger' : 'outline'}
                size="lg"
                disabled={!voice.sttSupported || sending}
                onClick={isListening ? voice.stopListening : voice.startListening}
                className={cn(isListening && 'animate-pulse motion-reduce:animate-none')}
              >
                {isListening ? (
                  <IconMicOff className="h-4.5 w-4.5" />
                ) : (
                  <IconMic className="h-4.5 w-4.5" />
                )}
              </IconButton>

              <IconButton
                label="Send message"
                variant="primary"
                size="lg"
                loading={sending}
                disabled={!draft.trim() || sending}
                onClick={() => handleSend()}
              >
                <IconSend className="h-4.5 w-4.5" />
              </IconButton>
            </div>

            {!voice.sttSupported && (
              <p className="text-[10px] text-charcoal-subtle">
                Browser speech recognition is not available here — typed input is fully supported.
              </p>
            )}
          </div>
        }
      >
        <div className="space-y-4">
          {/* Status + Language Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone={badgeMeta.tone} dot>
              {badgeMeta.label}
            </Badge>
            <Tabs
              active={language}
              onChange={(val) => {
                stopListening()
                setLanguage(val)
              }}
              items={LANG_OPTIONS}
            />
          </div>

          {health && health.status !== 'ready' && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50/75 px-3 py-2 text-[11px] text-amber-700">
              <IconInfo className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                {health.status === 'not_configured'
                  ? 'Assistant backend is live, waiting for GROQ_API_KEY and GROQ_MODEL configuration on the server.'
                  : health.status === 'disabled'
                    ? 'The AI assistant is currently disabled by server configuration.'
                    : 'Assistant endpoint is not reachable yet (deploy latest backend with /api/v1/assistant).'}
              </span>
            </div>
          )}

          {voice.ttsSupported && language === 'hi-IN' && !voice.hasHindiVoice && (
            <p className="text-[10px] text-charcoal-subtle">
              Note: No dedicated Hindi voice detected on this device; responses will display as
              text (browser fallback voice may be used).
            </p>
          )}

          {/* Conversation History */}
          {messages.length === 0 ? (
            <div className="space-y-3 rounded-xl border border-border-subtle bg-canvas p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-charcoal">
                <IconSparkles className="h-4 w-4 text-forest-700" />
                <span>Try asking</span>
              </div>
              <div className="flex flex-col gap-2">
                {suggestions.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => setDraft(prompt)}
                    className="interactive-card cursor-pointer rounded-lg border border-border-subtle bg-surface px-3 py-2 text-left text-xs text-charcoal-muted hover:border-forest-600/40 hover:text-charcoal"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3" aria-live="polite">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    'flex flex-col',
                    m.role === 'user' ? 'items-end' : 'items-start',
                  )}
                >
                  <div
                    className={cn(
                      'max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed',
                      m.role === 'user'
                        ? 'bg-forest-800 text-white dark:text-[#071A11]'
                        : 'border border-border-subtle bg-canvas text-charcoal',
                    )}
                  >
                    <p className="whitespace-pre-wrap">{m.text}</p>

                    {/* Tools called by the agent */}
                    {m.role === 'assistant' && m.toolsUsed?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {Array.from(new Set(m.toolsUsed)).map((toolName) => (
                          <span
                            key={toolName}
                            className="rounded-md border border-forest-600/25 bg-forest-50 px-1.5 py-0.5 font-mono text-[9px] text-forest-800"
                          >
                            {toolName}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Structured entities chips */}
                    {m.role === 'assistant' && m.entities && Object.keys(m.entities).length > 0 && !m.proposal && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {Object.entries(m.entities).map(([k, v]) => (
                          <span
                            key={k}
                            className="rounded-md border border-border-subtle bg-surface px-1.5 py-0.5 text-[10px] text-charcoal-muted"
                          >
                            {k.replace(/_/g, ' ')}: <strong className="text-charcoal">{String(v)}</strong>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Missing fields clarification pills */}
                    {m.role === 'assistant' && m.missingFields?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {m.missingFields.map((f) => (
                          <Badge key={f} tone="amber" className="text-[10px]">
                            Needs: {f.replace(/_/g, ' ')}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* Confirmation Card for proposed write operations */}
                    {m.role === 'assistant' && m.proposal && (
                      <AssistantActionCard
                        proposal={m.proposal}
                        outcomeStatus={m.proposalOutcome?.status || null}
                        outcomeMessage={m.proposalOutcome?.message || ''}
                        resultNav={m.proposalOutcome?.navigateTo || null}
                        busy={busyProposalId === m.proposal.proposal_id}
                        onConfirm={(p) => handleConfirmProposal(m.id, p)}
                        onReject={(p) => handleRejectProposal(m.id, p)}
                        onNavigate={handleNavigate}
                      />
                    )}

                    {/* Navigation shortcut */}
                    {m.role === 'assistant' && m.navigateTo && !m.proposal && m.authorized && (
                      <Button
                        size="xs"
                        variant="outline"
                        className="mt-2"
                        onClick={() => handleNavigate(m.navigateTo)}
                        icon={<IconArrowRight className="h-3.5 w-3.5" />}
                        iconPosition="right"
                        iconEffect="arrow"
                      >
                        Go to {m.navigateTo}
                      </Button>
                    )}

                    {/* TTS Speak / Stop control */}
                    {m.role === 'assistant' && voice.ttsSupported && (
                      <div className="mt-2 flex items-center justify-end">
                        <button
                          type="button"
                          onClick={() =>
                            isSpeaking
                              ? stopSpeaking()
                              : voice.speak(
                                  m.text,
                                  m.language === 'hi' || m.language === 'hinglish'
                                    ? 'hi-IN'
                                    : 'en-IN',
                                )
                          }
                          aria-label={isSpeaking ? 'Stop speaking' : 'Play spoken response'}
                          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-charcoal-subtle transition-colors hover:bg-surface-subtle hover:text-charcoal"
                        >
                          {isSpeaking ? (
                            <>
                              <IconVolumeOff className="h-3 w-3" /> Stop
                            </>
                          ) : (
                            <>
                              <IconVolume className="h-3 w-3" /> Listen
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              <div ref={scrollEndRef} />
            </div>
          )}

          {lastError && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-status-danger-border bg-status-danger-bg px-3 py-2 text-xs text-status-danger">
              <span className="min-w-0 truncate">{lastError}</span>
              <Button size="xs" variant="outline" onClick={() => handleSend()}>
                Retry
              </Button>
            </div>
          )}
        </div>
      </Drawer>
    </>
  )
}
