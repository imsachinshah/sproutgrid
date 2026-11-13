/** Minimal key-value surface the game needs. Implemented by Devvit Redis and an in-memory mock. */
export interface Store {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string, opts?: { nx?: boolean; expiration?: Date }): Promise<boolean>;
  del(key: string): Promise<void>;
  incrBy(key: string, by: number): Promise<number>;
  zAdd(key: string, member: string, score: number): Promise<void>;
  /** highest scores first */
  zTop(key: string, count: number): Promise<{ member: string; score: number }[]>;
  /** Set a TTL in seconds. No-op if the key does not exist (matches Redis). */
  expire(key: string, seconds: number): Promise<void>;
  zRem(key: string, members: string[]): Promise<void>;
}

export class MemoryStore implements Store {
  private kv = new Map<string, { v: string; exp?: number }>();
  private z = new Map<string, Map<string, number>>();
  private zexp = new Map<string, number>();
  now = () => Date.now();
  /** Serialisable snapshot (used by the local preview to survive reloads). Expired keys are dropped. */
  snapshot(): string {
    const kv: [string, { v: string; exp?: number }][] = [];
    for (const k of this.kv.keys()) { const e = this.live(k); if (e) kv.push([k, e]); }
    const z = [...this.z.entries()].filter(([key]) => this.zLive(key)).map(([key, m]) => [key, [...m.entries()]]);
    const zexp = [...this.zexp.entries()].filter(([key]) => this.z.has(key));
    return JSON.stringify({ v: 2, kv, z, zexp });
  }
  static restore(raw: string | null | undefined): MemoryStore {
    const s = new MemoryStore();
    if (!raw) return s;
    try {
      const d = JSON.parse(raw) as { v: number; kv: [string, { v: string; exp?: number }][]; z: [string, [string, number][]][]; zexp?: [string, number][] };
      if ((d?.v !== 1 && d?.v !== 2) || !Array.isArray(d.kv) || !Array.isArray(d.z)) return s;
      for (const [k, e] of d.kv) if (typeof k === 'string' && typeof e?.v === 'string') s.kv.set(k, { v: e.v, exp: typeof e.exp === 'number' ? e.exp : undefined });
      for (const [k, m] of d.z) s.z.set(k, new Map(m.filter(([mm, sc]) => typeof mm === 'string' && typeof sc === 'number')));
      if (Array.isArray(d.zexp)) for (const [k, exp] of d.zexp) if (typeof k === 'string' && typeof exp === 'number') s.zexp.set(k, exp);
      for (const k of [...s.kv.keys()]) if (k.includes(':lock:')) s.kv.delete(k); // never restore a stale lock
    } catch { return new MemoryStore(); }
    return s;
  }
  private live(k: string) {
    const e = this.kv.get(k);
    if (e && e.exp !== undefined && e.exp <= this.now()) { this.kv.delete(k); return undefined; }
    return e;
  }
  private zLive(k: string) {
    const exp = this.zexp.get(k);
    if (exp !== undefined && exp <= this.now()) { this.z.delete(k); this.zexp.delete(k); return false; }
    return this.z.has(k);
  }
  async get(k: string) { return this.live(k)?.v; }
  async set(k: string, v: string, o?: { nx?: boolean; expiration?: Date }) {
    if (o?.nx && this.live(k)) return false;
    this.kv.set(k, { v, exp: o?.expiration?.getTime() }); return true;
  }
  async incrBy(k: string, by: number) { const n = Number(this.live(k)?.v ?? 0) + by; this.kv.set(k, { v: String(n), exp: this.live(k)?.exp }); return n; }
  async zAdd(k: string, m: string, s: number) { if (!this.zLive(k) && !this.z.has(k)) this.z.set(k, new Map()); this.z.get(k)!.set(m, s); }
  async zTop(k: string, n: number) {
    if (!this.zLive(k)) return [];
    return [...(this.z.get(k) ?? new Map<string, number>()).entries()].map(([member, score]) => ({ member, score }))
      .sort((a, b) => b.score - a.score || a.member.localeCompare(b.member)).slice(0, n);
  }
  async expire(k: string, seconds: number) {
    const until = this.now() + seconds * 1000;
    const e = this.kv.get(k);
    if (e) e.exp = until;
    if (this.z.has(k)) this.zexp.set(k, until);
  }
  async zRem(k: string, members: string[]) { const m = this.z.get(k); if (m) for (const member of members) m.delete(member); }
  async del(k: string) { this.kv.delete(k); this.z.delete(k); this.zexp.delete(k); }
}

