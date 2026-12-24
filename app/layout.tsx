import type { Metadata, Viewport } from 'next'
import './globals.css'
import { lightTheme } from '@/lib/constants/theme'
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
  description: 'Your personal workspace for helpful AI assistants',
  applicationName: 'Agent Console',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Agent Console',
  },
  icons: {
    icon: [
      { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/icons/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  themeColor: lightTheme.primary,
  width: 'device-width',
  initialScale: 1,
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
                <div className="min-h-screen bg-background flex flex-col overflow-x-hidden">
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
