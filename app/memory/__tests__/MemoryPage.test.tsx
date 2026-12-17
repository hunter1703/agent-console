import '@testing-library/jest-dom/vitest'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import MemoryPage from '../page'
import { UIProvider } from '@/components/providers/UIProvider'
import { resetPreviewMemoriesForTest } from '@/lib/api/memory'
import { useUIStore } from '@/lib/store/ui'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('framer-motion', () => {
  const MOTION_PROPS = new Set([
    'whileHover',
    'whileTap',
    'initial',
    'animate',
    'exit',
    'transition',
  ])

  const cache = new Map<string, React.ComponentType<Record<string, unknown>>>()
  const getMotionComponent = (tag: string) => {
    if (!cache.has(tag)) {
      const MotionComponent = React.forwardRef<HTMLElement, Record<string, unknown>>(
        ({ children, ...rest }, ref) => {
          const domProps = Object.fromEntries(
            Object.entries(rest).filter(([key]) => !MOTION_PROPS.has(key))
          )
          return React.createElement(tag, { ...domProps, ref }, children as React.ReactNode)
        }
      )
      MotionComponent.displayName = `motion.${tag}`
      cache.set(tag, MotionComponent)
    }
    return cache.get(tag)!
  }

  return {
    motion: new Proxy(
      {},
      {
        get: (_target, prop: string) => getMotionComponent(prop),
      }
    ),
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  }
})

describe('MemoryPage', () => {
  beforeEach(() => {
    resetPreviewMemoriesForTest()
    useUIStore.setState({ dialogs: [], toasts: [] })
  })

  it('groups remembered facts by subject, asks confirmation on Forget, and shows a receipt', async () => {
    const user = userEvent.setup()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })

    render(
      <QueryClientProvider client={queryClient}>
        <UIProvider>
          <MemoryPage />
        </UIProvider>
      </QueryClientProvider>
    )

    expect(
      await screen.findByRole('heading', { name: 'Your Business' })
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Writing & Style' })).toBeInTheDocument()
    expect(
      screen.getByText('Your shop is Sunrise Bakery, open Tuesday to Sunday.')
    ).toBeInTheDocument()

    await user.click(
      screen.getByRole('button', {
        name: 'Forget: Your shop is Sunrise Bakery, open Tuesday to Sunday.',
      })
    )

    expect(screen.getByText('Forget this detail?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Confirm' }))

    const receipt = await screen.findByTestId('forget-receipt')
    expect(receipt).toHaveTextContent('Forgotten and removed')
    expect(receipt).toHaveTextContent('Sunrise Bakery')
    expect(
      screen.queryByText('Your shop is Sunrise Bakery, open Tuesday to Sunday.')
    ).not.toBeInTheDocument()
  })
})
