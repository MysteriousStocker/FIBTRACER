export class ApiRequestError extends Error {
  status: number;
  retryAfterSeconds?: number;
  code?: string;

  constructor(
    message: string,
    status: number,
    options?: { retryAfterSeconds?: number; code?: string }
  ) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.retryAfterSeconds = options?.retryAfterSeconds;
    this.code = options?.code;
  }
}

export async function safeFetchJson<T = any>(
  input: RequestInfo | URL,
  init?: RequestInit & { skipSessionExpiredEvent?: boolean }
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, init);
  } catch {
    throw new ApiRequestError(
      'Unable to reach the server. Please check your connection and try again.',
      0
    );
  }

  const rawText = await res.text();
  const trimmed = rawText.trim();

  // Guard against HTML responses (e.g. proxy 502/504, Vite SPA fallback, or Express HTML error pages)
  const isHtml =
    trimmed.startsWith('<') ||
    /^<!doctype/i.test(trimmed) ||
    /^<html/i.test(trimmed);

  let data: any = null;
  if (trimmed && !isHtml) {
    try {
      data = JSON.parse(trimmed);
    } catch {
      throw new ApiRequestError(
        res.ok
          ? 'Received an unexpected non-JSON response from the server.'
          : `Server returned an unexpected response (HTTP ${res.status}). Please try again.`,
        res.status
      );
    }
  }

  if (isHtml) {
    if (res.status === 401 && !init?.skipSessionExpiredEvent) {
      window.dispatchEvent(new CustomEvent('fibtracer:session-expired'));
    }
    const statusHint =
      res.status >= 500
        ? 'The server is temporarily busy or restarting. Please try again in a few seconds.'
        : res.status === 413
          ? 'The chart image payload is too large. Please try a smaller image.'
          : `Service returned an unexpected page (HTTP ${res.status || 502}). Please try again.`;
    throw new ApiRequestError(statusHint, res.status || 502);
  }

  if (!res.ok) {
    if (res.status === 401 && !init?.skipSessionExpiredEvent) {
      window.dispatchEvent(new CustomEvent('fibtracer:session-expired'));
    }
    const message =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (HTTP ${res.status}).`;
    throw new ApiRequestError(message, res.status, {
      retryAfterSeconds:
        typeof data?.retryAfterSeconds === 'number'
          ? data.retryAfterSeconds
          : undefined,
      code: typeof data?.code === 'string' ? data.code : undefined,
    });
  }

  return (data ?? {}) as T;
}
