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

  it('shows generated conversation title in ChatHeader once available instead of Untitled Conversation', () => {
    const { rerender } = render(
      <ChatHeader
        displayAgent={{ id: 'agent-1', name: 'Marketing Helper', description: 'Plans posts' }}
        session={{ id: 'conv-1', name: 'Untitled Conversation' }}
      />
    )
    expect(screen.getByRole('heading', { name: 'Chat with Marketing Helper' })).toBeInTheDocument()

    rerender(
      <ChatHeader
        displayAgent={{ id: 'agent-1', name: 'Marketing Helper', description: 'Plans posts' }}
        session={{ id: 'conv-1', name: 'Diwali Campaign Plan' }}
      />
    )
    expect(screen.getByRole('heading', { name: 'Diwali Campaign Plan' })).toBeInTheDocument()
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

  it('hides system, correction, and rejected_response items for non-admins and renders one quiet compaction divider (S4)', () => {
    const scrollRef = createRef<HTMLDivElement>()
    const systemMsg = {
      id: 'sys-1',
      messageId: 'sys-1',
      sessionId: 's1',
      role: 'system' as const,
      internal: true,
      content: 'Internal scheduled prompt note',
      createdTime: '2026-12-23T10:00:00Z',
      updatedTime: '2026-12-23T10:00:00Z',
    }
    const baseProps = {
      timeline: [
        { type: 'message' as const, id: 'sys-1', role: 'assistant' as const },
        { type: 'correction' as const, id: 'corr-1' },
        { type: 'correction' as const, id: 'rej-1' },
        { type: 'correction' as const, id: 'comp-1' },
        { type: 'correction' as const, id: 'comp-2' },
      ],
      streamingMessages: {},
      messageById: new Map([['sys-1', systemMsg]]),
      activeToolCalls: {},
      activePlan: null,
      interruptsMap: new Map(),
      correctionEvents: {
        'corr-1': {
          correctionId: 'corr-1',
          correctionType: 'violation',
          code: 'POLICY',
          message: 'Internal guardrail fired',
          timestamp: Date.now(),
        },
        'rej-1': {
          correctionId: 'rej-1',
          correctionType: 'rejected_response',
          code: 'rejected_response',
          message: 'Draft rejected by checker',
          timestamp: Date.now(),
        },
        'comp-1': {
          correctionId: 'comp-1',
          correctionType: 'compaction',
          code: 'compaction',
          message: 'Long internal summary #1',
          timestamp: Date.now(),
        },
        'comp-2': {
          correctionId: 'comp-2',
          correctionType: 'compaction',
          code: 'compaction',
          message: 'Long internal summary #2',
          timestamp: Date.now(),
        },
      },
      queuedMessageIds: [],
      isStreaming: false,
      isSending: false,
      scrollContainerRef: scrollRef,
      resolveAgentName: () => 'Assistant',
      onUnsendMessage: vi.fn(),
      onRollbackMessage: vi.fn(),
      onDismissCorrection: vi.fn(),
    }

    const { rerender } = render(<ChatTimeline {...baseProps} />)

    expect(screen.queryByText('Internal scheduled prompt note')).not.toBeInTheDocument()
    expect(screen.queryByText('Internal guardrail fired')).not.toBeInTheDocument()
    expect(screen.queryByText('Draft rejected by checker')).not.toBeInTheDocument()
    expect(screen.queryByText('Long internal summary #1')).not.toBeInTheDocument()
    expect(screen.getAllByTestId('compaction-divider')).toHaveLength(1)
    expect(screen.getByTestId('compaction-divider')).toHaveTextContent(
      'Earlier messages were summarised to keep this chat fast'
    )

    // Admin sees full correction / compaction cards
    useAuthStore.setState({ roleIds: ['admin'] })
    rerender(<ChatTimeline {...baseProps} />)
    expect(screen.getByText('Internal guardrail fired')).toBeInTheDocument()
    expect(screen.getByText('Draft rejected by checker')).toBeInTheDocument()
    expect(screen.getByText('Long internal summary #1')).toBeInTheDocument()
    expect(screen.queryByTestId('compaction-divider')).not.toBeInTheDocument()
  })

  it('shows "Waiting for your answer" with jump button on a paused run instead of Thinking or FailedReplyCard (S5)', async () => {
    const user = userEvent.setup()
    const scrollRef = createRef<HTMLDivElement>()
    const scrollIntoViewMock = vi.fn()
    Element.prototype.scrollIntoView = scrollIntoViewMock

    const pendingInterrupt = {
      id: 'int-pause',
      sessionId: 's-pause',
      type: 'DECISION' as const,
      question: 'Post this photo?',
      status: 'pending' as const,
      createdAt: '2026-12-23T12:00:00Z',
    }
    const userMsg = {
      id: 'u-pause',
      messageId: 'u-pause',
      sessionId: 's-pause',
      role: 'user' as const,
      content: 'Post photo to Instagram',
      createdTime: '2026-12-23T12:00:00Z',
      updatedTime: '2026-12-23T12:00:00Z',
    }

    const { rerender } = render(
      <ChatTimeline
        timeline={[
          { type: 'message', id: 'u-pause', role: 'user' },
          { type: 'interrupt', id: 'int-pause' },
        ]}
        streamingMessages={{}}
        messageById={new Map([['u-pause', userMsg]])}
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={new Map([['int-pause', pendingInterrupt]])}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={true}
        isSending={false}
        connectionStatus="disconnected"
        activeSessionId="s-pause"
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Social Writer'}
        onUnsendMessage={vi.fn()}
        onRollbackMessage={vi.fn()}
        onRetryLastMessage={vi.fn()}
        onDismissCorrection={vi.fn()}
      />
    )

    expect(screen.getByTestId('waiting-for-answer')).toHaveTextContent('Waiting for your answer')
    expect(screen.queryByTestId('typing-indicator')).not.toBeInTheDocument()
    expect(screen.queryByTestId('failed-reply-card')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Jump to approval' }))
    expect(scrollIntoViewMock).toHaveBeenCalledTimes(1)

    // Once answered (no longer pending) while stream resumes, Thinking… returns
    const resolvedMap = new Map([
      ['int-pause', { ...pendingInterrupt, status: 'resolved' as const }],
    ])
    rerender(
      <ChatTimeline
        timeline={[
          { type: 'message', id: 'u-pause', role: 'user' },
          { type: 'interrupt', id: 'int-pause' },
        ]}
        streamingMessages={{}}
        messageById={new Map([['u-pause', userMsg]])}
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={resolvedMap}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={true}
        isSending={false}
        connectionStatus="connected"
        activeSessionId="s-pause"
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Social Writer'}
        onUnsendMessage={vi.fn()}
        onRollbackMessage={vi.fn()}
        onRetryLastMessage={vi.fn()}
        onDismissCorrection={vi.fn()}
      />
    )

    expect(screen.queryByTestId('waiting-for-answer')).not.toBeInTheDocument()
    expect(screen.getByTestId('typing-indicator')).toHaveTextContent('Thinking…')
  })

  it('allows queuing a follow-up in MessageInput while streaming and renders queued chip + Take back action (S7)', async () => {
    const user = userEvent.setup()
    const onSend = vi.fn()
    const onUnsend = vi.fn()
    const scrollRef = createRef<HTMLDivElement>()

    const { rerender } = render(
      <MessageInput
        value="Follow up note"
        onChange={vi.fn()}
        onSend={onSend}
        onStop={vi.fn()}
        isStreaming={true}
        canQueueWhileStreaming={true}
      />
    )

    expect(screen.getByRole('button', { name: 'Stop the answer' })).toBeInTheDocument()
    const sendButton = screen.getByRole('button', { name: 'Send message' })
    expect(sendButton).not.toBeDisabled()
    await user.click(sendButton)
    expect(onSend).toHaveBeenCalledWith('Follow up note', [])

    const queuedMsg = {
      id: 'm-q',
      messageId: 'm-q',
      sessionId: 's1',
      role: 'user' as const,
      content: 'Follow up note',
      createdTime: '2026-12-23T12:00:00Z',
      updatedTime: '2026-12-23T12:00:00Z',
    }
    rerender(
      <ChatTimeline
        timeline={[{ type: 'message', id: 'm-q', role: 'user' }]}
        streamingMessages={{}}
        messageById={new Map([['m-q', queuedMsg]])}
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={new Map()}
        correctionEvents={{}}
        queuedMessageIds={['m-q']}
        isStreaming={true}
        isSending={false}
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Social Writer'}
        onUnsendMessage={onUnsend}
        onRollbackMessage={vi.fn()}
        onDismissCorrection={vi.fn()}
      />
    )

    const chip = screen.getByTestId('queued-message-chip')
    expect(chip).toHaveTextContent('Waiting — will be sent after the current answer')
    await user.click(screen.getByRole('button', { name: 'Take back queued message' }))
    expect(onUnsend).toHaveBeenCalledWith('m-q')
  })

  it('shows Try again only on the latest assistant answer (S8)', async () => {
    const user = userEvent.setup()
    const onRetryAnswer = vi.fn()
    const scrollRef = createRef<HTMLDivElement>()

    const u1 = {
      id: 'u1',
      messageId: 'u1',
      sessionId: 's1',
      role: 'user' as const,
      content: 'First prompt',
      metadata: { runId: 'run-1' },
      createdTime: '2026-12-23T10:00:00Z',
      updatedTime: '2026-12-23T10:00:00Z',
    }
    const a1 = {
      id: 'a1',
      messageId: 'a1',
      sessionId: 's1',
      role: 'assistant' as const,
      content: 'Older answer',
      metadata: { runId: 'run-1' },
      createdTime: '2026-12-23T10:00:05Z',
      updatedTime: '2026-12-23T10:00:05Z',
    }
    const u2 = {
      id: 'u2',
      messageId: 'u2',
      sessionId: 's1',
      role: 'user' as const,
      content: 'Second prompt',
      metadata: { runId: 'run-2' },
      createdTime: '2026-12-23T10:01:00Z',
      updatedTime: '2026-12-23T10:01:00Z',
    }
    const a2 = {
      id: 'a2',
      messageId: 'a2',
      sessionId: 's1',
      role: 'assistant' as const,
      content: 'Latest answer',
      metadata: { runId: 'run-2' },
      createdTime: '2026-12-23T10:01:05Z',
      updatedTime: '2026-12-23T10:01:05Z',
    }

    render(
      <ChatTimeline
        timeline={[
          { type: 'message', id: 'u1', role: 'user' },
          { type: 'message', id: 'a1', role: 'assistant' },
          { type: 'message', id: 'u2', role: 'user' },
          { type: 'message', id: 'a2', role: 'assistant' },
        ]}
        streamingMessages={{}}
        messageById={
          new Map([
            ['u1', u1],
            ['a1', a1],
            ['u2', u2],
            ['a2', a2],
          ])
        }
        activeToolCalls={{}}
        activePlan={null}
        interruptsMap={new Map()}
        correctionEvents={{}}
        queuedMessageIds={[]}
        isStreaming={false}
        isSending={false}
        scrollContainerRef={scrollRef}
        resolveAgentName={() => 'Social Writer'}
        onUnsendMessage={vi.fn()}
        onRollbackMessage={vi.fn()}
        onRetryAnswer={onRetryAnswer}
        onDismissCorrection={vi.fn()}
      />
    )

    const tryAgainButtons = screen.getAllByRole('button', { name: 'Try again' })
    expect(tryAgainButtons).toHaveLength(1)

    await user.click(tryAgainButtons[0])
    await user.click(screen.getByRole('button', { name: 'Yes, replace' }))
    expect(onRetryAnswer).toHaveBeenCalledWith('a2', 'run-2')
  })
})
