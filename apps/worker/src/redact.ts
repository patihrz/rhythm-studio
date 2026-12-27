const SECRET_KEY = /token|cookie|password|passwd|secret|authorization|api[_-]?key|sessionid|csrftoken|local[_-]?auth/i;

export function redactSecrets(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (depth > 6) return '[truncated]';

  if (typeof value === 'string') {
    return value
      .replace(/prsa_[a-zA-Z0-9]+/g, 'prsa_[REDACTED]')
      .replace(/api_token=[^&\s"]+/gi, 'api_token=[REDACTED]')
      .replace(/(sessionid|csrftoken|ds_user_id)=([^;\s"]+)/gi, '$1=[REDACTED]')
      .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [REDACTED]');
  }

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSecrets(item, depth + 1));
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SECRET_KEY.test(key) ? '[REDACTED]' : redactSecrets(nested, depth + 1);
    }
    return out;
  }

  return value;
}

export function formatHttpFailure(err: unknown, fallback = 'Unknown worker error'): {
  message: string;
  status?: number;
  endpoint?: string;
  body?: unknown;
} {
  if (typeof err === 'object' && err && 'isAxiosError' in err) {
    const axiosErr = err as {
      message?: string;
      config?: { url?: string; baseURL?: string; method?: string };
      response?: { status?: number; data?: unknown };
    };
    const status = axiosErr.response?.status;
    const endpoint = `${(axiosErr.config?.method || 'POST').toUpperCase()} ${axiosErr.config?.url || ''}`.trim();
    const body = redactSecrets(axiosErr.response?.data);
    const bodyText =
      body == null
        ? ''
        : typeof body === 'string'
        ? body
        : JSON.stringify(body);
    return {
      status,
      endpoint,
      body,
      message: status
        ? `HTTP ${status} ${endpoint}${bodyText ? ` body=${bodyText}` : ''}`
        : axiosErr.message || fallback,
    };
  }

  return { message: err instanceof Error ? err.message : fallback };
}
