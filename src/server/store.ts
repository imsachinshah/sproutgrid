/** Minimal key-value surface the game needs. Implemented by Devvit Redis and an in-memory mock. */
export interface Store {
  get(key: string): Promise<string | undefined>;
  set(key: string, value: string, opts?: { nx?: boolean; expiration?: Date }): Promise<boolean>;
  del(key: string): Promise<void>;
  incrBy(key: string, by: number): Promise<number>;
  zAdd(key: string, member: string, score: number): Promise<void>;
  /** highest scores first */
  zTop(key: string, count: number): Promise<{ member: string; score: number }[]>;
}

export class MemoryStore implements Store {
  private kv = new Map<string, { v: string; exp?: number }>();
  private z = new Map<string, Map<string, number>>();
  now = () => Date.now();
  private live(k: string) {
    const e = this.kv.get(k);
    if (e && e.exp !== undefined && e.exp <= this.now()) { this.kv.delete(k); return undefined; }
    return e;
  }
  async get(k: string) { return this.live(k)?.v; }
  async set(k: string, v: string, o?: { nx?: boolean; expiration?: Date }) {
    if (o?.nx && this.live(k)) return false;
    this.kv.set(k, { v, exp: o?.expiration?.getTime() }); return true;
  }
  async del(k: string) { this.kv.delete(k); }
  async incrBy(k: string, by: number) { const n = Number(this.live(k)?.v ?? 0) + by; this.kv.set(k, { v: String(n), exp: this.live(k)?.exp }); return n; }
  async zAdd(k: string, m: string, s: number) { if (!this.z.has(k)) this.z.set(k, new Map()); this.z.get(k)!.set(m, s); }
  async zTop(k: string, n: number) {
    return [...(this.z.get(k) ?? new Map<string, number>()).entries()].map(([member, score]) => ({ member, score }))
      .sort((a, b) => b.score - a.score || a.member.localeCompare(b.member)).slice(0, n);
  }
}
