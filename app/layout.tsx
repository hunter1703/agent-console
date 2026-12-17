import type { Metadata } from 'next'
import './globals.css'
import { ThemeProvider } from '@/components/providers/ThemeProvider'
import { QueryProvider } from '@/components/providers/QueryProvider'
import { UIProvider } from '@/components/providers/UIProvider'
import { AuthProvider } from '@/components/providers/AuthProvider'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { SkipLinks } from '@/components/common/SkipLinks'
import { Header } from '@/components/layout/Header'
import { MainContent } from '@/components/layout/MainContent'
import { FloatingThemeToggle } from '@/components/layout/FloatingThemeToggle'
import { FloatingDashboardButton } from '@/components/layout/FloatingDashboardButton'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { Analytics } from '@vercel/analytics/next'

export const metadata: Metadata = {
  title: 'Agent Console',
  description: 'Modern, animated, user-friendly interface for AI agents',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth">
      <body className="antialiased">
        <SkipLinks />
        <ThemeProvider>
          <QueryProvider>
            <ErrorBoundary>
              <AuthProvider>
              <UIProvider>
                <div className="min-h-screen bg-background flex flex-col">
                  <Header />
                  <MainContent>
                    {children}
                  </MainContent>
                  <FloatingThemeToggle />
                  <FloatingDashboardButton />
                </div>
              </UIProvider>
              </AuthProvider>
            </ErrorBoundary>
          </QueryProvider>
        </ThemeProvider>
        <SpeedInsights />
        <Analytics />
      </body>
    </html>
  )
}
