import { useCallback, useEffect, useState } from 'react'

/**
 * Lightweight browser-native SpeechSynthesis hook for optional read-aloud playback.
 * Microphone / SpeechRecognition capture has been removed in favor of reliable text input.
 */
export function useVoiceAssistant(language = 'hi-IN') {
  const [ttsSupported] = useState(
    () => typeof window !== 'undefined' && 'speechSynthesis' in window,
  )
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [hasHindiVoice, setHasHindiVoice] = useState(false)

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
      stopSpeaking()
    }
  }, [stopSpeaking])

  return {
    ttsSupported,
    hasHindiVoice,
    isSpeaking,
    speak,
    stopSpeaking,
  }
}
