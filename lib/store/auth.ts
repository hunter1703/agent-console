import { create } from 'zustand'
import { devtools } from 'zustand/middleware'
import { authApi, type MeResponse, type MeUser } from '@/lib/api/auth'
import { DEV_CONFIG } from '@/lib/config/env'

export interface AuthState {
  isAuthenticated: boolean
  isChecking: boolean
  user: MeUser | null
  roleIds: string[]

  // Actions
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  setAuthenticated: (status: boolean, me?: Pick<MeResponse, 'user' | 'roleIds'>) => void
  checkAuth: () => Promise<void>
}

export const useAuthStore = create<AuthState>()(
  devtools(
    (set, get) => ({
      isAuthenticated: false,
      isChecking: true,
      user: null,
      roleIds: [],

      login: async (username, password) => {
        await authApi.login(username, password)
        if (typeof window !== 'undefined') {
          // Matches backend IdentityProvider.SESSION_LIFETIME (7 days)
          const expiry = Date.now() + 7 * 24 * 60 * 60 * 1000
          localStorage.setItem('sessionExpiry', expiry.toString())
        }
        let user: MeUser | null = null
        let roleIds: string[] = []
        try {
          const me = await authApi.me()
          user = me?.user
            ? {
                ...me.user,
                username:
                  typeof me.user.username === 'string' && me.user.username.trim()
                    ? me.user.username
                    : username,
              }
            : { id: username, username }
          roleIds = Array.isArray(me?.roleIds) ? me.roleIds : []
        } catch {
          // Keep login resilient if /me fails immediately after sign-in
          user = { id: username, username }
        }
        set({ isAuthenticated: true, user, roleIds })
      },

      logout: async () => {
        try {
          await authApi.logout()
        } catch (error) {
          console.error('Logout failed:', error)
        } finally {
          if (typeof window !== 'undefined') localStorage.removeItem('sessionExpiry')
          set({ isAuthenticated: false, user: null, roleIds: [] })
        }
      },

      setAuthenticated: (status, me) =>
        set({
          isAuthenticated: status,
          isChecking: false,
          user: status ? (me?.user ?? null) : null,
          roleIds: status ? (me?.roleIds ?? []) : [],
        }),

      checkAuth: async () => {
        if (!get().isAuthenticated) {
          set({ isChecking: true })
        }
        try {
          const me = await authApi.me()
          set({
            isAuthenticated: true,
            isChecking: false,
            user: me?.user ?? null,
            roleIds: Array.isArray(me?.roleIds) ? me.roleIds : [],
          })
        } catch (error: unknown) {
          const errStatus = (error as { status?: number })?.status
          if (errStatus === 401 || errStatus === 403) {
            if (typeof window !== 'undefined') localStorage.removeItem('sessionExpiry')
          }
          set({ isAuthenticated: false, isChecking: false, user: null, roleIds: [] })
        }
      },
    }),
    {
      name: 'auth-store',
      enabled: DEV_CONFIG.debug,
    }
  )
)
