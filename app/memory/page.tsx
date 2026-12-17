'use client'

import { useEffect } from 'react'
import { Sparkles } from 'lucide-react'
import { Card } from '@/components/common/Card'
import { PageTransition } from '@/components/common/PageTransition'
import { useUIStore } from '@/lib/store/ui'

export default function MemoryPage() {
  const setPageTitle = useUIStore(state => state.setPageTitle)

  useEffect(() => {
    setPageTitle('Memory')
  }, [setPageTitle])

  return (
    <PageTransition pageKey="memory">
      <div className="min-h-full bg-background">
        <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
          <h1 className="text-3xl font-bold text-text-primary mb-2">What I remember about you</h1>
          <p className="text-text-secondary mb-8">
            Facts and preferences your assistants keep handy so you do not have to repeat yourself.
          </p>
          <Card className="p-8 text-center">
            <Sparkles size={40} className="mx-auto text-primary mb-3" />
            <h2 className="text-lg font-semibold text-text-primary mb-1">Nothing saved yet</h2>
            <p className="text-sm text-text-secondary">
              As you chat, helpful preferences will appear here for you to review or remove anytime.
            </p>
          </Card>
        </div>
      </div>
    </PageTransition>
  )
}
