import { redisCommand, redisConfigured } from './redis.ts';

export interface CachedResponse {
  status: 200;
  contentType: string;
  cacheControl: string;
  body: string;
  storedAt: number;
}

const freshFor = 5 * 60_000;
const retainFor = 24 * 60 * 60_000;
const memoryLimit = 8;
const memory = new Map<string, CachedResponse>();
let lastWarning = 0;

function warnRedis(error: unknown) {
  if (Date.now() - lastWarning < 60_000) return;
  lastWarning = Date.now();
  console.warn('Grid Jobs Redis cache unavailable; using process memory', error instanceof Error ? error.name : 'Unknown error');
}

function cacheRedisConfigured() {
  const hasURL = Boolean(process.env.UPSTASH_REDIS_REST_URL);
  const hasToken = Boolean(process.env.UPSTASH_REDIS_REST_TOKEN);
  if (hasURL !== hasToken) {
    warnRedis(new Error('Incomplete Redis configuration'));
    return false;
  }
  return redisConfigured();
}

function validEntry(value: unknown): value is CachedResponse {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<CachedResponse>;
  return entry.status === 200 &&
    typeof entry.contentType === 'string' &&
    typeof entry.cacheControl === 'string' &&
    typeof entry.body === 'string' &&
    typeof entry.storedAt === 'number' &&
    Number.isFinite(entry.storedAt) &&
    entry.storedAt <= Date.now() + 60_000;
}

function remember(key: string, entry: CachedResponse) {
  memory.delete(key);
  memory.set(key, entry);
  while (memory.size > memoryLimit) {
    const oldest = memory.keys().next().value;
    if (oldest === undefined) break;
    memory.delete(oldest);
  }
}

function usable(entry: CachedResponse | undefined) {
  if (!entry) return null;
  const age = Math.max(0, Date.now() - entry.storedAt);
  if (age > retainFor) return null;
  return { entry, stale: age > freshFor };
}

export function jobsCacheKey(url: URL) {
  const requested = url.searchParams.get('catalog');
  const catalog = requested === 'kg' || requested === 'kz'
    ? `regional:${requested}`
    : requested === 'regional'
      ? 'regional:all'
      : requested === 'industry'
        ? 'industry'
        : 'racing';
  const detail = url.searchParams.get('detail');
  return `gridjobs:api:v1:${catalog}:${detail === null ? 'feed' : `detail:${encodeURIComponent(detail)}`}`;
}

export async function readJobsCache(key: string) {
  if (cacheRedisConfigured()) {
    try {
      const result = await redisCommand(['GET', key]);
      if (typeof result === 'string') {
        const parsed: unknown = JSON.parse(result);
        if (validEntry(parsed)) {
          remember(key, parsed);
          return usable(parsed);
        }
        console.warn('Grid Jobs Redis cache entry is invalid');
      }
    } catch (error) {
      warnRedis(error);
    }
  }
  return usable(memory.get(key));
}

export async function writeJobsCache(key: string, entry: CachedResponse) {
  remember(key, entry);
  if (!cacheRedisConfigured()) return;
  try {
    await redisCommand(['SET', key, JSON.stringify(entry), 'EX', String(retainFor / 1000)]);
  } catch (error) {
    warnRedis(error);
  }
}

export function staleResponseBody(entry: CachedResponse) {
  try {
    const payload: unknown = JSON.parse(entry.body);
    if (!payload || typeof payload !== 'object' || !('sources' in payload) || !Array.isArray(payload.sources)) {
      return entry.body;
    }
    const sources = payload.sources.map((source: unknown) => {
      if (!source || typeof source !== 'object' || Array.isArray(source)) return source;
      const item = source as Record<string, unknown>;
      return item.status === 'live'
        ? { ...item, status: 'cached', reason: 'Using the last successful cached response' }
        : item;
    });
    return JSON.stringify({ ...payload, sources });
  } catch {
    console.warn('Grid Jobs cached response could not be decoded');
    return entry.body;
  }
}
