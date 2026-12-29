import { AuctionDB } from './db.js';

const GIST_FILENAME = 'fc27-auction-state.json';

export class CloudAutoSync {
  private db: AuctionDB;
  private token: string | null;
  private gistId: string | null;
  private debounceTimer: NodeJS.Timeout | null = null;
  private syncing = false;
  private pending = false;

  constructor(db: AuctionDB) {
    this.db = db;
    this.token = process.env.GITHUB_TOKEN?.trim() || null;
    this.gistId = process.env.BACKUP_GIST_ID?.trim() || null;
  }

  public isEnabled(): boolean {
    return Boolean(this.token && this.gistId);
  }

  /** Automatically restores the latest saved auction state from private GitHub Gist on server startup */
  public async restoreOnStartup(): Promise<boolean> {
    if (!this.isEnabled()) return false;
    try {
      const res = await fetch(`https://api.github.com/gists/${this.gistId}`, {
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'FC27-Auction-Server',
        },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) {
        console.warn(`[CloudAutoSync] Could not fetch Gist (${res.status}). Starting with local DB.`);
        return false;
      }
      const data = (await res.json()) as {
        files?: Record<string, { content?: string; raw_url?: string; truncated?: boolean }>;
      };
      const file = data.files?.[GIST_FILENAME];
      if (!file) {
        console.log('[CloudAutoSync] Gist has no saved state yet — will initialize on first change.');
        return false;
      }

      let rawContent = file.content ?? '';
      if (file.truncated && file.raw_url) {
        const rawRes = await fetch(file.raw_url, {
          headers: { Authorization: `Bearer ${this.token}`, 'User-Agent': 'FC27-Auction-Server' },
          signal: AbortSignal.timeout(10000),
        });
        if (rawRes.ok) rawContent = await rawRes.text();
      }

      if (!rawContent.trim() || rawContent.trim() === '{}') return false;
      const parsed = JSON.parse(rawContent);
      if (!parsed.config || !Array.isArray(parsed.managers) || !Array.isArray(parsed.players)) {
        return false;
      }

      this.db.restoreBackup(parsed);
      console.log(
        `[CloudAutoSync] Restored auction state automatically (${parsed.managers.length} managers, ${parsed.players.length} players).`
      );
      return true;
    } catch (err) {
      console.warn('[CloudAutoSync] Restore failed:', err instanceof Error ? err.message : err);
      return false;
    }
  }

  /** Schedules a debounced background save to the private GitHub Gist */
  public scheduleSave() {
    if (!this.isEnabled()) return;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      this.flushNow().catch(() => {});
    }, 2000);
  }

  public async flushNow(): Promise<void> {
    if (!this.isEnabled()) return;
    if (this.syncing) {
      this.pending = true;
      return;
    }
    this.syncing = true;
    try {
      const snapshot = this.db.exportBackup();
      const res = await fetch(`https://api.github.com/gists/${this.gistId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${this.token}`,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
          'User-Agent': 'FC27-Auction-Server',
        },
        body: JSON.stringify({
          files: {
            [GIST_FILENAME]: {
              content: JSON.stringify(snapshot),
            },
          },
        }),
        signal: AbortSignal.timeout(12000),
      });
      if (!res.ok) {
        console.warn(`[CloudAutoSync] Background save failed (${res.status}).`);
      }
    } catch (err) {
      console.warn('[CloudAutoSync] Background save error:', err instanceof Error ? err.message : err);
    } finally {
      this.syncing = false;
      if (this.pending) {
        this.pending = false;
        this.scheduleSave();
      }
    }
  }
}
