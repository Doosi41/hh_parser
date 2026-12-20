import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { tmpdir } from 'node:os';
import type { Job, JobResolution } from '../../shared/types.ts';

export class ResolutionStore {
  private db: DatabaseSync;
  constructor(filename: string) {
    this.db = new DatabaseSync(filename);
    this.db.exec(`
      PRAGMA busy_timeout = 1500;
      CREATE TABLE IF NOT EXISTS job_resolutions (
        id TEXT PRIMARY KEY, fingerprint TEXT NOT NULL,
        source_url TEXT NOT NULL, original_url TEXT, direct_apply_url TEXT,
        ats_provider TEXT, is_verified INTEGER NOT NULL DEFAULT 0,
        verified_at TEXT, expires_at INTEGER NOT NULL
      );
    `);
    const columns = new Set(this.db.prepare('PRAGMA table_info(job_resolutions)').all().map(row => row.name));
    if (!columns.has('company_url')) this.db.exec('ALTER TABLE job_resolutions ADD COLUMN company_url TEXT');
    if (!columns.has('resolution_status')) {
      this.db.exec("ALTER TABLE job_resolutions ADD COLUMN resolution_status TEXT NOT NULL DEFAULT 'source_only'");
      this.db.exec("UPDATE job_resolutions SET resolution_status='verified' WHERE is_verified=1");
    }
  }

  read(job: Job, fingerprint: string, now: number): JobResolution | undefined {
    const row = this.db.prepare(`
      SELECT source_url, company_url, original_url, direct_apply_url, ats_provider, is_verified, verified_at, resolution_status
      FROM job_resolutions WHERE id = ? AND fingerprint = ? AND expires_at > ?
    `).get(job.id,fingerprint,now);
    if (row) return {...row,is_verified:row.is_verified === 1} as JobResolution;
  }

  write(job: Job, fingerprint: string, result: JobResolution, expires: number) {
    this.db.prepare(`
      INSERT INTO job_resolutions (id,fingerprint,source_url,original_url,direct_apply_url,ats_provider,is_verified,verified_at,expires_at,company_url,resolution_status)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET fingerprint=excluded.fingerprint, source_url=excluded.source_url,
        original_url=excluded.original_url, direct_apply_url=excluded.direct_apply_url,
        ats_provider=excluded.ats_provider, is_verified=excluded.is_verified,
        verified_at=excluded.verified_at, expires_at=excluded.expires_at,
        company_url=excluded.company_url, resolution_status=excluded.resolution_status
      WHERE excluded.expires_at >= job_resolutions.expires_at OR excluded.fingerprint <> job_resolutions.fingerprint
    `).run(job.id,fingerprint,result.source_url,result.original_url,result.direct_apply_url,
      result.ats_provider,Number(result.is_verified),result.verified_at,expires,result.company_url,result.resolution_status);
  }

  prune(now: number) {
    this.db.prepare('DELETE FROM job_resolutions WHERE expires_at < ?').run(now-7*86400_000);
  }

  close() { this.db.close(); }
}

let store:ResolutionStore | undefined;
export function resolutionStore() {
  if (store) return store;
  try {
    store = new ResolutionStore(process.env.GRID_RESOLVER_DB ||
      (process.env.VERCEL ? resolve(tmpdir(),'grid-job-resolver.sqlite') : resolve('grid-job-resolver.sqlite')));
  } catch {
    store = new ResolutionStore(':memory:');
  }
  store.prune(Date.now());
  return store;
}
