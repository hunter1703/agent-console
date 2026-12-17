import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MessageInput } from '../MessageInput'

describe('MessageInput voice typing', () => {
  const originalSpeechRecognition = (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition
  const originalWebkitSpeechRecognition = (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition

  afterEach(() => {
    ;(window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = originalSpeechRecognition
    ;(window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition = originalWebkitSpeechRecognition
  })

  it('shows a graceful message when the browser does not support speech recognition', async () => {
    const user = userEvent.setup()
    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition
    delete (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition

    render(<MessageInput value="" onChange={vi.fn()} />)

    await user.click(screen.getByRole('button', { name: 'Start voice typing' }))

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent(/isn't supported in this browser/i)

    await user.click(screen.getByRole('button', { name: 'Dismiss voice notice' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('supports English, Hindi, and Gujarati selection, listening state, and transcript insertion', async () => {
    const user = userEvent.setup()
    let latestInstance: {
      lang: string
      onresult: ((e: unknown) => void) | null
      onend: (() => void) | null
      start: ReturnType<typeof vi.fn>
      stop: ReturnType<typeof vi.fn>
    } | null = null

    function MockSpeechRecognition() {
      const instance = {
        lang: '',
        continuous: false,
        interimResults: false,
        onresult: null as ((e: unknown) => void) | null,
        onerror: null as ((e: unknown) => void) | null,
        onend: null as (() => void) | null,
        start: vi.fn(),
        stop: vi.fn(),
      }
      latestInstance = instance
      return instance
    }

    ;(window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = MockSpeechRecognition

    function ControlledInput() {
      const [val, setVal] = useState('')
      return <MessageInput value={val} onChange={setVal} />
    }

    render(<ControlledInput />)

    const languageSelect = screen.getByLabelText('Voice language')
    expect(screen.getByRole('option', { name: 'English' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Hindi' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Gujarati' })).toBeInTheDocument()

    await user.selectOptions(languageSelect, 'gu-IN')
    await user.click(screen.getByRole('button', { name: 'Start voice typing' }))

    expect(latestInstance?.lang).toBe('gu-IN')
    expect(latestInstance?.start).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('Listening in Gujarati')

    act(() => {
      latestInstance?.onresult?.({
        resultIndex: 0,
        results: [{ isFinal: true, 0: { transcript: 'નમસ્તે' } }],
      })
      latestInstance?.onend?.()
    })

    expect(screen.getByRole('textbox')).toHaveValue('નમસ્તે')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
