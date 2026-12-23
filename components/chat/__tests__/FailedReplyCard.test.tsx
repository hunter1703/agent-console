import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React, { createRef } from 'react'
import { ChatTimeline } from '../ChatTimeline'
import { FailedReplyCard, shouldShowFailedReplyCard } from '../FailedReplyCard'
import { useAuthStore } from '@/lib/store/auth'
import type { Message as ApiMessage } from '@/lib/api/types'
import type { TimelineItem } from '@/lib/store/chat'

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

describe('FailedReplyCard and failed session handling (A1)', () => {
  beforeEach(() => {
    useAuthStore.setState({
      isAuthenticated: true,
      isChecking: false,
      user: { id: 'u1', displayName: 'Megh Thakkar' },
      roleIds: ['user'],
    })
  })

  it('shows FailedReplyCard in ChatTimeline for a FAILED session with no reply after the last user message', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()
    const onStartNew = vi.fn()
    const scrollRef = createRef<HTMLDivElement>()

    const userMsg: ApiMessage = {
      id: 'u-msg-1',
      messageId: 'u-msg-1',
      sessionId: 'sess-failed',
      role: 'user',
      content: 'Write an Instagram caption for Diwali sweets',
      createdTime: '2026-12-20T10:00:00Z',
      updatedTime: '2026-12-20T10:00:00Z',
    }

    const timeline: TimelineItem[] = [{ type: 'message', id: 'u-msg-1', role: 'user' }]
    const messageById = new Map<string, ApiMessage>([['u-msg-1', userMsg]])

    render(
      <ChatTimeline
        timeline={timeline}
        streamingMessages={{}}
        messageById={messageById}
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={new Map()}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={false}
        isSending={false}
        sessionStatus="FAILED"
        connectionStatus="disconnected"
        activeSessionId="sess-failed"
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Social Writer'}
        onUnsendMessage={vi.fn()}
        onRollbackMessage={vi.fn()}
        onRetryLastMessage={onRetry}
        onStartNewChat={onStartNew}
        onDismissCorrection={vi.fn()}
      />
    )

    const alert = screen.getByRole('alert')
    expect(alert).toBeInTheDocument()
    expect(screen.getByText("Sorry, I couldn't finish that answer.")).toBeInTheDocument()
    expect(
      screen.getByText('This sometimes happens when the assistant is busy. Your message is saved.')
    ).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Start a new chat' }))
    expect(onStartNew).toHaveBeenCalledTimes(1)
  })

  it('shows card when connectionStatus is error and nothing is streaming, and hides when answered', () => {
    const timeline: TimelineItem[] = [{ type: 'message', id: 'u1', role: 'user' }]
    const messageById = new Map<string, ApiMessage>([
      [
        'u1',
        {
          id: 'u1',
          messageId: 'u1',
          sessionId: 's1',
          role: 'user',
          content: 'Hello',
          createdTime: '2026-12-20T10:00:00Z',
          updatedTime: '2026-12-20T10:00:00Z',
        },
      ],
    ])

    expect(
      shouldShowFailedReplyCard({
        sessionStatus: 'ACTIVE',
        connectionStatus: 'error',
        isStreaming: false,
        timeline,
        messageById,
        streamingMessages: {},
      })
    ).toBe(true)

    const answeredTimeline: TimelineItem[] = [
      ...timeline,
      { type: 'message', id: 'a1', role: 'assistant' },
    ]
    messageById.set('a1', {
      id: 'a1',
      messageId: 'a1',
      sessionId: 's1',
      role: 'assistant',
      content: 'Happy to help!',
      createdTime: '2026-12-20T10:01:00Z',
      updatedTime: '2026-12-20T10:01:00Z',
    })

    expect(
      shouldShowFailedReplyCard({
        sessionStatus: 'FAILED',
        connectionStatus: 'disconnected',
        isStreaming: false,
        timeline: answeredTimeline,
        messageById,
        streamingMessages: {},
      })
    ).toBe(false)
  })

  it('renders standalone FailedReplyCard with alert role', () => {
    render(<FailedReplyCard onRetry={vi.fn()} />)
    expect(screen.getByRole('alert')).toHaveTextContent("Sorry, I couldn't finish that answer.")
  })

  it('uses lastRunFailed without session.status and shows backend error to admins only (S3)', () => {
    const timeline: TimelineItem[] = [{ type: 'message', id: 'u1', role: 'user' }]
    const messageById = new Map<string, ApiMessage>([
      [
        'u1',
        {
          id: 'u1',
          messageId: 'u1',
          sessionId: 'conv-1',
          role: 'user',
          content: 'Check inventory',
          createdTime: '2026-12-23T10:00:00Z',
          updatedTime: '2026-12-23T10:00:00Z',
        },
      ],
    ])

    // Shop owner (non-admin) sees card when lastRunFailed=true, without raw error
    const { rerender } = render(
      <FailedReplyCard onRetry={vi.fn()} errorMessage="Upstream timeout 504" />
    )
    expect(screen.queryByTestId('failed-reply-admin-error')).not.toBeInTheDocument()

    // Admin sees muted error line
    useAuthStore.setState({ roleIds: ['admin'] })
    rerender(<FailedReplyCard onRetry={vi.fn()} errorMessage="Upstream timeout 504" />)
    expect(screen.getByTestId('failed-reply-admin-error')).toHaveTextContent('Upstream timeout 504')

    // lastRunFailed shows card; paused interrupt suppresses it
    expect(
      shouldShowFailedReplyCard({
        lastRunFailed: true,
        connectionStatus: 'connected',
        isStreaming: false,
        timeline,
        messageById,
        streamingMessages: {},
      })
    ).toBe(true)

    expect(
      shouldShowFailedReplyCard({
        lastRunFailed: true,
        hasPendingInterrupt: true,
        connectionStatus: 'disconnected',
        isStreaming: false,
        timeline,
        messageById,
        streamingMessages: {},
      })
    ).toBe(false)

    // Closed stream with no assistant reply shows card when not paused
    expect(
      shouldShowFailedReplyCard({
        lastRunFailed: false,
        connectionStatus: 'disconnected',
        isStreaming: false,
        timeline,
        messageById,
        streamingMessages: {},
      })
    ).toBe(true)

    // Stopped by user never shows FailedReplyCard even if RUN_ERROR arrived
    expect(
      shouldShowFailedReplyCard({
        lastRunFailed: true,
        userStoppedRun: true,
        connectionStatus: 'disconnected',
        isStreaming: false,
        timeline,
        messageById,
        streamingMessages: {},
      })
    ).toBe(false)
  })
})
