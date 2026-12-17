'use client'

import { useEffect } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { Card } from '@/components/common/Card'
import { PageTransition } from '@/components/common/PageTransition'
import { useUIStore } from '@/lib/store/ui'

export default function ApprovalsPage() {
  const setPageTitle = useUIStore(state => state.setPageTitle)

  useEffect(() => {
    setPageTitle('Approvals')
  }, [setPageTitle])

  return (
    <PageTransition pageKey="approvals">
      <div className="min-h-full bg-background">
        <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
          <h1 className="text-3xl font-bold text-text-primary mb-2">Approvals</h1>
          <p className="text-text-secondary mb-8">
            Review items where an assistant is waiting for your okay.
          </p>
          <Card className="p-8 text-center">
            <CheckCircle2 size={40} className="mx-auto text-success mb-3" />
            <h2 className="text-lg font-semibold text-text-primary mb-1">All caught up</h2>
            <p className="text-sm text-text-secondary">
              Nothing is waiting for your approval right now.
            </p>
          </Card>
        </div>
      </div>
    </PageTransition>
  )
}
