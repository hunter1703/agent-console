'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type VoiceLanguageCode = 'en-IN' | 'hi-IN' | 'gu-IN'

export interface VoiceLanguageOption {
  code: VoiceLanguageCode
  label: 'English' | 'Hindi' | 'Gujarati'
}

export const VOICE_LANGUAGES: readonly VoiceLanguageOption[] = [
  { code: 'en-IN', label: 'English' },
  { code: 'hi-IN', label: 'Hindi' },
  { code: 'gu-IN', label: 'Gujarati' },
] as const

interface SpeechRecognitionResultEventLike {
  resultIndex: number
  results: ArrayLike<{
    isFinal: boolean
    0: { transcript: string }
  }>
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionResultEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return win.SpeechRecognition || win.webkitSpeechRecognition || null
}

function mapSpeechErrorMessage(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone access is off. Please allow microphone access in your browser settings.'
    case 'no-speech':
      return "I didn't hear anything — try tapping the mic and speaking again."
    case 'audio-capture':
      return 'No microphone was found on this device.'
    case 'network':
      return 'Voice typing needs an internet connection right now.'
    default:
      return 'Voice typing stopped unexpectedly. Please try again or type your message.'
  }
}

export interface UseSpeechRecognitionOptions {
  onFinalTranscript: (transcript: string) => void
}

export function useSpeechRecognition({ onFinalTranscript }: UseSpeechRecognitionOptions) {
  const [language, setLanguage] = useState<VoiceLanguageCode>('en-IN')
  const [isListening, setIsListening] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)
  const onTranscriptRef = useRef(onFinalTranscript)
  useEffect(() => {
    onTranscriptRef.current = onFinalTranscript
  }, [onFinalTranscript])

  const isSupported = typeof window !== 'undefined' && getSpeechRecognitionConstructor() !== null

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop()
    } catch {
      // Ignore stop errors if already ended
    }
    recognitionRef.current = null
    setIsListening(false)
  }, [])

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop()
      } catch {
        // Ignore cleanup errors
      }
      recognitionRef.current = null
    }
  }, [])

  const startListening = useCallback(() => {
    const Recognition = getSpeechRecognitionConstructor()
    if (!Recognition) {
      setErrorMessage(
        "Voice typing isn't supported in this browser. Try Chrome or Safari, or type your message."
      )
      setIsListening(false)
      return
    }

    setErrorMessage(null)

    try {
      const recognition = new Recognition()
      recognition.lang = language
      recognition.continuous = false
      recognition.interimResults = false

      recognition.onresult = (event) => {
        let finalText = ''
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]
          if (result.isFinal && result[0]?.transcript) {
            finalText += result[0].transcript
          }
        }
        const cleaned = finalText.trim()
        if (cleaned) {
          onTranscriptRef.current(cleaned)
        }
      }

      recognition.onerror = (event) => {
        if (event.error !== 'aborted') {
          setErrorMessage(mapSpeechErrorMessage(event.error))
        }
        setIsListening(false)
      }

      recognition.onend = () => {
        setIsListening(false)
        recognitionRef.current = null
      }

      recognitionRef.current = recognition
      recognition.start()
      setIsListening(true)
    } catch {
      setErrorMessage('Could not start voice typing. Please try again.')
      setIsListening(false)
    }
  }, [language])

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }, [isListening, startListening, stopListening])

  const clearError = useCallback(() => {
    setErrorMessage(null)
  }, [])

  return {
    isSupported,
    isListening,
    language,
    setLanguage,
    errorMessage,
    clearError,
    startListening,
    stopListening,
    toggleListening,
  }
}
