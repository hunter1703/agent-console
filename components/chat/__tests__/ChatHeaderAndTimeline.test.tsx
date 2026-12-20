import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React, { createRef } from 'react'
import { ChatHeader } from '../ChatHeader'
import { ChatTimeline, getTimelineItemEstimatedSize } from '../ChatTimeline'
import { MessageInput } from '../MessageInput'
import { useAuthStore } from '@/lib/store/auth'

const mockPush = vi.fn()

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}))

vi.mock('@/components/chat/VirtualTimelineList', () => ({
  VirtualTimelineList: ({
    itemCount,
    renderItem,
  }: {
    itemCount: number
    renderItem: (idx: number) => React.ReactNode
  }) => (
    <div>
      {Array.from({ length: itemCount }, (_, i) => (
        <React.Fragment key={i}>{renderItem(i)}</React.Fragment>
      ))}
    </div>
  ),
}))

describe('ChatHeader and ChatTimeline helpers', () => {
  beforeEach(() => {
    mockPush.mockReset()
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'u1', displayName: 'Megh' },
      roleIds: ['user'],
    })
  })

  it('renders agent display name, description, and Home button', async () => {
    const user = userEvent.setup()
    render(
      <ChatHeader
        displayAgent={{ id: 'agent-1', name: 'Marketing Helper', description: 'Plans posts' }}
      />
    )

    expect(screen.getByRole('heading', { name: 'Chat with Marketing Helper' })).toBeInTheDocument()
    expect(screen.getByText('Plans posts')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Home/i }))
    expect(mockPush).toHaveBeenCalledWith('/dashboard')
  })

  it('estimates stable virtualized sizes by timeline item type', () => {
    expect(getTimelineItemEstimatedSize('message')).toBe(110)
    expect(getTimelineItemEstimatedSize('tool_call')).toBe(76)
    expect(getTimelineItemEstimatedSize('plan')).toBe(76)
    expect(getTimelineItemEstimatedSize('interrupt')).toBe(260)
    expect(getTimelineItemEstimatedSize('correction')).toBe(150)
    expect(getTimelineItemEstimatedSize('reasoning')).toBe(150)
    expect(getTimelineItemEstimatedSize(undefined)).toBe(150)
  })

  it('shows Thinking indicator in ChatTimeline while RUNNING and disables follow-up actions', () => {
    const scrollRef = createRef<HTMLDivElement>()
    const msg = {
      id: 'a1',
      messageId: 'a1',
      sessionId: 's1',
      role: 'assistant' as const,
      content: 'Here is a draft reply.',
      createdTime: '2026-12-20T10:00:00Z',
      updatedTime: '2026-12-20T10:00:00Z',
    }

    render(
      <ChatTimeline
        timeline={[{ type: 'message', id: 'a1', role: 'assistant' }]}
        streamingMessages={{}}
        messageById={new Map([['a1', msg]])}
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={new Map()}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={false}
        isSending={false}
        sessionStatus="RUNNING"
        actionsDisabled={true}
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Social Writer'}
        onUnsendMessage={vi.fn()}
        onRollbackMessage={vi.fn()}
        onFollowUp={vi.fn()}
        onDismissCorrection={vi.fn()}
      />
    )

    expect(screen.getByTestId('typing-indicator')).toHaveTextContent('Thinking…')
    expect(screen.getByRole('button', { name: 'Make shorter' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Translate answer' })).toBeDisabled()
  })

  it('keeps typing enabled in MessageInput while disabling Send button when disabled is true', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn()
    const onChange = vi.fn()

    render(
      <MessageInput
        value="Draft next message"
        onChange={onChange}
        onSend={onSend}
        disabled={true}
        isStreaming={false}
      />
    )

    const textarea = screen.getByRole('textbox')
    expect(textarea).not.toBeDisabled()
    await user.type(textarea, '!')
    expect(onChange).toHaveBeenCalled()

    const sendButton = screen.getByRole('button', { name: 'Send message' })
    expect(sendButton).toBeDisabled()
    expect(sendButton).toHaveAttribute('aria-disabled', 'true')
    expect(sendButton).toHaveAttribute('title', 'Please wait for the current answer')

    await user.click(sendButton)
    expect(onSend).not.toHaveBeenCalled()
  })

  it('hides empty bubble header and AnswerActions on textless tool-only agent turns while keeping tool cards visible', () => {
    const scrollRef = createRef<HTMLDivElement>()
    const emptyAgentMsg = {
      id: 'a-empty',
      messageId: 'a-empty',
      sessionId: 's1',
      role: 'assistant' as const,
      content: '   \n  ',
      createdTime: '2026-12-20T10:00:00Z',
      updatedTime: '2026-12-20T10:00:00Z',
    }

    render(
      <ChatTimeline
        timeline={[
          { type: 'tool_call', id: 'tc-1' },
          { type: 'message', id: 'a-empty', role: 'assistant' },
        ]}
        streamingMessages={{}}
        messageById={new Map([['a-empty', emptyAgentMsg]])}
        activeToolCalls={{
          'tc-1': {
            toolCallId: 'tc-1',
            toolName: 'brave_search',
            status: 'completed',
            startTime: '2026-12-20T10:00:00Z',
            endTime: '2026-12-20T10:00:01Z',
          },
        }}
        activePlan={null}
        interruptsMap={new Map()}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={false}
        isSending={false}
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Web Research'}
        onUnsendMessage={vi.fn()}
        onRollbackMessage={vi.fn()}
        onFollowUp={vi.fn()}
        onDismissCorrection={vi.fn()}
      />
    )

    expect(screen.getByText('Finished searching the web')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Copy answer' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Make shorter' })).not.toBeInTheDocument()
    expect(screen.queryByText('Web Research')).not.toBeInTheDocument()
  })
})
