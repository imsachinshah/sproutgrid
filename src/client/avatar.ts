/** Accept only a real http(s) Snoovatar URL; otherwise the UI uses the botanical fallback. */
export function isSnoovatarUrl(url: string | undefined): url is string {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}
