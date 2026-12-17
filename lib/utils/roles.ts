import type { MeUser } from '@/lib/api/auth'

/**
 * Checks whether the current user has an admin role based on `/v1/auth/me` roleIds
 * (or an explicit role property on the user record). Defaults to false so
 * technical/internal UI stays hidden from normal users.
 */
export function isAdminUser(
  roleIds: readonly string[] | undefined | null,
  user?: MeUser | null
): boolean {
  if (Array.isArray(roleIds)) {
    const hasAdminRoleId = roleIds.some(
      roleId => typeof roleId === 'string' && roleId.toLowerCase().includes('admin')
    )
    if (hasAdminRoleId) return true
  }

  const userRole = typeof user?.role === 'string' ? user.role.toLowerCase() : ''
  return userRole === 'admin' || userRole.includes('admin')
}
