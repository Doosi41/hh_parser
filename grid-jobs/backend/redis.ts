export function redisConfigured() {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL?.startsWith('https://') &&
    process.env.UPSTASH_REDIS_REST_TOKEN,
  );
}

export async function redisCommand(command: readonly (string | number)[]): Promise<unknown> {
  const endpoint = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!endpoint || !token || !endpoint.startsWith('https://')) {
    throw new Error('Upstash Redis is not configured');
  }
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('Upstash Redis URL must be HTTPS without embedded credentials');
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(1500),
  });
  if (!response.ok) throw new Error(`Upstash Redis returned HTTP ${response.status}`);
  const payload = await response.json() as { result?: unknown; error?: unknown };
  if (payload.error) throw new Error('Upstash Redis command failed');
  return payload.result;
}
