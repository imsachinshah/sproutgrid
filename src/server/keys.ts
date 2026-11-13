/** Redis key helpers and the 30-day retention window required by Devvit Rules. */
export const DAY_TTL_SECONDS = 30 * 24 * 60 * 60;

export const k = {
  best: (d: string, u: string) => `pp:${d}:best:${u}`,
  layout: (d: string, u: string) => `pp:${d}:layout:${u}`,
  name: (d: string, u: string) => `pp:${d}:name:${u}`,
  attempts: (d: string, u: string) => `pp:${d}:attempts:${u}`,
  lock: (d: string, u: string) => `pp:${d}:lock:${u}`,
  board: (d: string) => `pp:${d}:leaderboard`,
  communityTotal: (d: string) => `pp:${d}:community:total`,
  contributors: (d: string) => `pp:${d}:community:contributors`,
  meta: (d: string) => `pp:${d}:meta`,
  post: (d: string) => `pp:${d}:post`,
  postLock: (d: string) => `pp:${d}:post:lock`,
  index: (d: string) => `pp:${d}:index`,
  sticky: (d: string) => `pp:${d}:sticky`,
};

export const streakKey = (userId: string) => `pp:streak:${userId}`;
export const subscribedKey = (userId: string) => `pp:subscribed:${userId}`;
export const flairKey = (userId: string) => `pp:flair:${userId}`;
export const snooKey = (username: string) => `pp:snoo:${username}`;
export const userIndexKey = (userId: string) => `pp:user:${userId}:index`;


export const postMapKey = (postId: string) => `pp:post:${postId.trim()}`;
export const commentMapKey = (commentId: string) => `pp:comment:${commentId.trim()}`;
export const reportKey = (id: string) => `pp:report:${id}`;

/** Look up a Reddit fullname under both `t3_abc` and `abc` forms. */
export function idVariants(id: string): string[] {
  const s = id.trim();
  if (!s) return [];
  const bare = s.replace(/^t[13]_/, '');
  const out = new Set<string>([s, bare, `t3_${bare}`, `t1_${bare}`]);
  return [...out];
}
