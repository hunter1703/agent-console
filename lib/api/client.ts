/**
 * API Client
 * 
 * Centralized HTTP client with retry logic, error handling, and type safety.
 * Based on Open WebUI's consistent error handling pattern.
 */

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export class APIError extends Error {
  public readonly code?: string;

  constructor(
    message: string,
    public status: number,
    public details?: unknown,
    code?: string
  ) {
    super(message);
    this.name = 'APIError';
    if (code !== undefined) {
      this.code = code;
    } else if (
      details &&
      typeof details === 'object' &&
      ('code' in details) &&
      (typeof details.code === 'string' || typeof details.code === 'number')
    ) {
      this.code = String(details.code);
    }
  }
}

export function looksTechnicalErrorText(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (
    (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
    (trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    return true;
  }
  return (
    /\n\s*at\s+[\w.$<>]+\(/.test(trimmed) ||
    /\b(Exception|NullPointerException|IllegalArgumentException|RuntimeException|StackTrace|Caused by:)\b/.test(
      trimmed
    ) ||
    /\b[a-z]+\.[a-z]+\.[A-Z]\w+Exception\b/.test(trimmed)
  );
}

export function mapStatusToFriendlyErrorMessage(
  status: number,
  backendMessage?: string,
  options?: { isAdmin?: boolean; conflictMessage?: string }
): string {
  if (status === 401) return 'Please sign in again';
  if (status === 403) return "You don't have access to this";
  if (status === 404) return 'This chat no longer exists';
  if (status >= 500) return 'Something went wrong on our side. Please try again.';

  if (status === 409) {
    if (options?.conflictMessage) return options.conflictMessage;
    if (backendMessage && (options?.isAdmin || !looksTechnicalErrorText(backendMessage))) {
      return backendMessage;
    }
    return 'Please wait for the current answer to finish';
  }

  if (backendMessage && (options?.isAdmin || !looksTechnicalErrorText(backendMessage))) {
    return backendMessage;
  }

  return 'Something went wrong. Please try again.';
}

export async function parseAPIErrorFromResponse(response: Response): Promise<APIError> {
  const text = await response.text().catch(() => '');
  let parsed: Record<string, unknown> = {};

  if (text) {
    try {
      const json = JSON.parse(text);
      if (json && typeof json === 'object') {
        parsed = json as Record<string, unknown>;
      }
    } catch {
      parsed = { rawMessage: text };
    }
  }

  const code =
    typeof parsed.code === 'string' || typeof parsed.code === 'number'
      ? String(parsed.code)
      : undefined;
  const rawMessage =
    typeof parsed.message === 'string' && parsed.message.trim()
      ? parsed.message.trim()
      : typeof parsed.rawMessage === 'string' && parsed.rawMessage.trim()
        ? parsed.rawMessage.trim()
        : undefined;

  const status = response.status;
  const friendlyMessage = mapStatusToFriendlyErrorMessage(status, rawMessage);
  return new APIError(friendlyMessage, status, parsed, code);
}

export interface FetchOptions extends RequestInit {
  retries?: number;
  backoff?: number;
  timeout?: number;
}

/**
 * Fetch with automatic retry and exponential backoff
 */
export async function fetchWithRetry<T>(
  url: string,
  options: FetchOptions = {}
): Promise<T> {
  const {
    retries = 3,
    backoff = 1000,
    timeout = 30000,
    ...fetchOptions
  } = options;

  let lastError: Error | null = null;

  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      // Create abort controller for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), timeout);

      const response = await fetch(url, {
        credentials: 'include',
        ...fetchOptions,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          ...fetchOptions.headers,
        },
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw await parseAPIErrorFromResponse(response);
      }

      if (response.status === 204) {
        return {} as T;
      }

      const text = await response.text();
      return text ? JSON.parse(text) : ({} as T);
    } catch (error) {
      lastError = error as Error;

      // Don't retry on 4xx errors (client errors)
      if (error instanceof APIError && error.status >= 400 && error.status < 500) {
        throw error;
      }

      // Don't retry on abort (timeout)
      if (error instanceof Error && error.name === 'AbortError') {
        throw new APIError('Request timeout', 408, error);
      }

      // Last attempt, throw error
      if (attempt === retries - 1) {
        throw error;
      }

      // Exponential backoff
      const delay = backoff * Math.pow(2, attempt);
      console.log(`Retry attempt ${attempt + 1}/${retries} after ${delay}ms`);
      await sleep(delay);
    }
  }

  throw lastError;
}

/**
 * Standard API call wrapper
 */
export async function apiCall<T>(
  endpoint: string,
  options: FetchOptions = {}
): Promise<T> {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:8080';
  const url = `${baseUrl}${endpoint}`;

  return fetchWithRetry<T>(url, options);
}

/**
 * GET request
 */
export async function get<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  return apiCall<T>(endpoint, {
    ...options,
    method: 'GET',
  });
}

/**
 * POST request
 */
export async function post<T>(
  endpoint: string,
  data?: unknown,
  options: FetchOptions = {}
): Promise<T> {
  return apiCall<T>(endpoint, {
    ...options,
    method: 'POST',
    body: data ? JSON.stringify(data) : undefined,
  });
}

/**
 * PUT request
 */
export async function put<T>(
  endpoint: string,
  data?: unknown,
  options: FetchOptions = {}
): Promise<T> {
  return apiCall<T>(endpoint, {
    ...options,
    method: 'PUT',
    body: data ? JSON.stringify(data) : undefined,
  });
}

/**
 * DELETE request
 */
export async function del<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  return apiCall<T>(endpoint, {
    ...options,
    method: 'DELETE',
  });
}

/**
 * PATCH request
 */
export async function patch<T>(
  endpoint: string,
  data?: unknown,
  options: FetchOptions = {}
): Promise<T> {
  return apiCall<T>(endpoint, {
    ...options,
    method: 'PATCH',
    body: data ? JSON.stringify(data) : undefined,
  });
}

/**
 * Legacy compatibility export
 * @deprecated Use individual HTTP methods (get, post, put, del) instead
 */
export const apiClient = {
  get,
  post,
  put,
  delete: del,
  patch,
};

export type RequestOptions = FetchOptions;
