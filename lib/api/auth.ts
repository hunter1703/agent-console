import { post, get, put } from './client';

/**
 * The caller's own user record, as `/v1/auth/me` returns it (backend `MeResponse`).
 * `user` is null while the caller is not logged in.
 */
export interface MeUser {
  id: string;
  displayName?: string;
  email?: string;
  phone?: string;
  [key: string]: unknown;
}

export interface MeResponse {
  customerId: string;
  user: MeUser | null;
  /** The ids of every role mapped directly to the caller's principal. */
  roleIds: string[];
}

/** The fields the caller may change about themselves. */
export interface UpdateMeRequest {
  displayName?: string;
  email?: string;
  phone?: string;
}

export const authApi = {
  login: async (username: string, password: string): Promise<void> => {
    return post<void>('/v1/auth/login', {
      type: 'password',
      username,
      password,
    });
  },
  
  logout: async (): Promise<void> => {
    return post<void>('/v1/auth/logout');
  },

  me: async (): Promise<MeResponse> => {
    let hasSession = false;
    if (typeof window !== 'undefined') {
      const expiry = localStorage.getItem('sessionExpiry');
      if (expiry && Date.now() < parseInt(expiry, 10)) {
        hasSession = true;
      } else if (expiry) {
        localStorage.removeItem('sessionExpiry');
      }
    }
    return get<MeResponse>('/v1/auth/me', { retries: hasSession ? 3 : 1 });
  },

  /** Change the caller's own name, email and phone; nothing else about the user can change here. */
  updateMe: async (profile: UpdateMeRequest): Promise<MeUser> => {
    return put<MeUser>('/v1/auth/me', profile);
  }
};
