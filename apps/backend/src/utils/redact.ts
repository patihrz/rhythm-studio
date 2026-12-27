const SECRET_KEY = /token|cookie|password|passwd|secret|authorization|api[_-]?key|sessionid|csrftoken|local[_-]?auth|webhook/i;

export function redactSecrets(value: unknown, depth = 0): unknown {
  if (value == null) return value;
  if (depth > 6) return '[truncated]';

  if (typeof value === 'string') {
    return value
      .replace(/prsa_[a-zA-Z0-9]+/g, 'prsa_[REDACTED]')
      .replace(/api_token=[^&\s"]+/gi, 'api_token=[REDACTED]')
      .replace(/(sessionid|csrftoken|ds_user_id)=([^;\s"]+)/gi, '$1=[REDACTED]')
      .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [REDACTED]')
      .replace(/https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/\S+/gi, '[DISCORD_WEBHOOK_REDACTED]')
      .replace(/\b\d{6,12}:[A-Za-z0-9_-]{20,}\b/g, '[TELEGRAM_TOKEN_REDACTED]');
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
