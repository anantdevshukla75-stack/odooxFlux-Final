import { useCallback, useEffect, useRef, useState } from 'react'

function getSpeechRecognitionCtor() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

/**
 * Browser-native Web Speech API hook for STT (hi-IN / en-IN) and TTS.
 * - Microphone starts ONLY on explicit user action (never continuous background capture).
 * - Gracefully degrades to typed input on unsupported browsers or denied permissions.
 * - Does not send raw audio to the backend or Groq.
 */
export function useVoiceAssistant(language = 'hi-IN') {
  const recognitionRef = useRef(null)
  const [sttSupported] = useState(() => Boolean(getSpeechRecognitionCtor()))
  const [ttsSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  )

  const [isListening, setIsListening] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState('')
  const [finalTranscript, setFinalTranscript] = useState('')
  const [permissionDenied, setPermissionDenied] = useState(false)
  const [speechError, setSpeechError] = useState('')

  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasHindiVoice, setHasHindiVoice] = useState(false)

  // Detect available TTS voices (Hindi voices vary across OS/browser)
  useEffect(() => {
    if (!ttsSupported) return undefined
    const checkVoices = () => {
      try {
        const voices = window.speechSynthesis.getVoices() || []
        setHasHindiVoice(voices.some((v) => v.lang?.toLowerCase().startsWith('hi')))
      } catch {
        setHasHindiVoice(false)
      }
    }
    checkVoices()
    window.speechSynthesis.addEventListener?.('voiceschanged', checkVoices)
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', checkVoices)
    }
  }, [ttsSupported])

  const stopSpeaking = useCallback(() => {
    if (!ttsSupported) return
    try {
      window.speechSynthesis.cancel()
    } catch {
      // Ignore synthesis cancel errors
    }
    setIsSpeaking(false)
  }, [ttsSupported])

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        // Already stopped
      }
      recognitionRef.current = null
    }
    setIsListening(false)
    setInterimTranscript('')
  }, [])

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      setSpeechError('Voice input is not supported in this browser. Please type your request.')
      return
    }

    stopSpeaking()
    setSpeechError('')
    setPermissionDenied(false)
    setInterimTranscript('')

    try {
      const recognition = new Ctor()
      recognition.lang = language
      recognition.continuous = false
      recognition.interimResults = true
      recognition.maxAlternatives = 1

      recognition.onstart = () => {
        setIsListening(true)
      }

      recognition.onresult = (event) => {
        let interim = ''
        let finalized = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0]?.transcript || ''
          if (event.results[i].isFinal) {
            finalized += text
          } else {
            interim += text
          }
        }
        setInterimTranscript(interim.trim())
        if (finalized.trim()) {
          setFinalTranscript((prev) => (prev ? `${prev} ${finalized.trim()}` : finalized.trim()))
        }
      }

      recognition.onerror = (event) => {
        const code = event?.error
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          setPermissionDenied(true)
          setSpeechError('Microphone permission denied. Allow mic access or type below.')
        } else if (code === 'no-speech') {
          setSpeechError('No speech detected. Try speaking again or type your message.')
        } else if (code === 'audio-capture') {
          setSpeechError('No microphone detected on this device.')
        } else if (code === 'aborted') {
          setSpeechError('')
        } else {
          setSpeechError('Voice recognition failed. Please try again or type below.')
        }
        setIsListening(false)
        setInterimTranscript('')
      }

      recognition.onend = () => {
        setIsListening(false)
        setInterimTranscript('')
        recognitionRef.current = null
      }

      recognitionRef.current = recognition
      recognition.start()
    } catch {
      setIsListening(false)
      setSpeechError('Could not start microphone capture. Please type your message.')
    }
  }, [language, stopSpeaking])

  const clearTranscript = useCallback(() => {
    setFinalTranscript('')
    setInterimTranscript('')
    setSpeechError('')
  }, [])

  const speak = useCallback(
    (text, langOverride) => {
      if (!ttsSupported || !text) return
      stopSpeaking()
      try {
        const targetLang = langOverride || language
        const utterance = new SpeechSynthesisUtterance(text)
        utterance.lang = targetLang
        const voices = window.speechSynthesis.getVoices() || []
        const prefix = targetLang.slice(0, 2).toLowerCase()
        const match =
          voices.find((v) => v.lang?.toLowerCase() === targetLang.toLowerCase()) ||
          voices.find((v) => v.lang?.toLowerCase().startsWith(prefix))
        if (match) utterance.voice = match
        utterance.onstart = () => setIsSpeaking(true)
        utterance.onend = () => setIsSpeaking(false)
        utterance.onerror = () => setIsSpeaking(false)
        window.speechSynthesis.speak(utterance)
      } catch {
        setIsSpeaking(false)
      }
    },
    [language, stopSpeaking, ttsSupported],
  )

  useEffect(() => {
    return () => {
      stopListening()
      stopSpeaking()
    }
  }, [stopListening, stopSpeaking])

  return {
    sttSupported,
    ttsSupported,
    hasHindiVoice,
    isListening,
    isSpeaking,
    interimTranscript,
    finalTranscript,
    permissionDenied,
    speechError,
    startListening,
    stopListening,
    clearTranscript,
    speak,
    stopSpeaking,
    setFinalTranscript,
  }
}
