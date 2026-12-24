/**
 * Memoization Hooks
 * 
 * Custom hooks for memoizing expensive computations.
 * Based on Open WebUI's performance optimization patterns.
 */

import { useMemo, useCallback, useRef, useEffect } from 'react';
import type { Interrupt, Message, ToolCall } from '@/lib/api/types';
import type { Plan } from '@/types/planning';

/**
 * Memoized message chain computation
 */
export function useMemoizedMessageChain(
  sessionId: string,
  getMessageChain: (sessionId: string) => Message[]
): Message[] {
  return useMemo(
    () => getMessageChain(sessionId),
    [sessionId, getMessageChain]
  );
}

/**
 * Memoized timeline building
 */
export interface TimelineItem {
  type: 'message' | 'tool' | 'plan' | 'interrupt';
  id: string;
  timestamp: number;
  data: Message | ToolCall | Plan | Interrupt;
}

export function useMemoizedTimeline(
  messages: Message[],
  toolCalls: Record<string, ToolCall>,
  plans: Record<string, Plan>,
  interrupts: Record<string, Interrupt>
): TimelineItem[] {
  return useMemo(() => {
    const items: TimelineItem[] = [];

    // Add messages
    messages.forEach((msg) => {
      items.push({
        type: 'message',
        id: msg.id,
        timestamp: msg.createdTime ? new Date(msg.createdTime).getTime() : 0,
        data: msg,
      });
    });

    // Add tool calls
    Object.values(toolCalls).forEach((tc) => {
      items.push({
        type: 'tool',
        id: tc.toolCallId,
        timestamp: new Date(tc.startTime).getTime(),
        data: tc,
      });
    });

    // Add plans
    Object.values(plans).forEach((plan) => {
      items.push({
        type: 'plan',
        id: plan.planId,
        timestamp: plan.createdTime ? new Date(plan.createdTime).getTime() : 0,
        data: plan,
      });
    });

    // Add interrupts
    Object.values(interrupts).forEach((conf) => {
      items.push({
        type: 'interrupt',
        id: conf.interruptId,
        timestamp: 0,
        data: conf,
      });
    });

    // Sort by timestamp
    return items.sort((a, b) => a.timestamp - b.timestamp);
  }, [messages, toolCalls, plans, interrupts]);
}

/**
 * Memoized filtered messages
 */
export function useMemoizedFilteredMessages(
  messages: Message[],
  filter: (msg: Message) => boolean
): Message[] {
  return useMemo(
    () => messages.filter(filter),
    [messages, filter]
  );
}

/**
 * Memoized message search
 */
export function useMemoizedMessageSearch(
  messages: Message[],
  searchTerm: string
): Message[] {
  return useMemo(() => {
    if (!searchTerm.trim()) {
      return messages;
    }

    const lowerSearchTerm = searchTerm.toLowerCase();
    return messages.filter((msg) =>
      msg.content.toLowerCase().includes(lowerSearchTerm)
    );
  }, [messages, searchTerm]);
}

/**
 * Debounced callback
 */
export function useDebouncedCallback<TArgs extends unknown[]>(
  callback: (...args: TArgs) => unknown,
  delay: number = 500
): (...args: TArgs) => void {
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const debouncedCallback = useCallback(
    (...args: TArgs) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = setTimeout(() => {
        callback(...args);
      }, delay);
    },
    [callback, delay]
  );

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return debouncedCallback;
}

/**
 * Throttled callback
 */
export function useThrottledCallback<TArgs extends unknown[]>(
  callback: (...args: TArgs) => unknown,
  delay: number = 500
): (...args: TArgs) => void {
  const lastCallRef = useRef<number>(0);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const throttledCallback = useCallback(
    (...args: TArgs) => {
      const now = Date.now();
      const timeSinceLastCall = now - lastCallRef.current;

      if (timeSinceLastCall >= delay) {
        lastCallRef.current = now;
        callback(...args);
      } else {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }

        timeoutRef.current = setTimeout(() => {
          lastCallRef.current = Date.now();
          callback(...args);
        }, delay - timeSinceLastCall);
      }
    },
    [callback, delay]
  );

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return throttledCallback;
}

/**
 * Memoized selector from store
 */
export function useMemoizedSelector<T, R>(
  selector: (state: T) => R,
  state: T,
  dependencies: unknown[] = []
): R {
  return useMemo(
    () => selector(state),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dynamic caller-supplied dependency list
    [selector, state, dependencies]
  );
}
