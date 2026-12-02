/**
 * Browsers hand us a push "endpoint" URL and the server later POSTs to it. Only the real push
 * services are accepted, so a forged subscription can't make the server call arbitrary hosts.
 */
const PUSH_HOST_PATTERNS: RegExp[] = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge (Chromium), Samsung, Android
  /^(?:[a-z0-9-]+\.)*push\.services\.mozilla\.com$/, // Firefox
  /^(?:[a-z0-9-]+\.)*push\.apple\.com$/, // Safari, iOS home-screen apps
  /^(?:[a-z0-9-]+\.)*notify\.windows\.com$/, // legacy Edge / Windows
];

export function isAllowedPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return false;
  return PUSH_HOST_PATTERNS.some((pattern) => pattern.test(url.hostname.toLowerCase()));
}

/** The push service says this subscription is gone for good: forget it. */
export function isExpiredSubscriptionStatus(statusCode: number | undefined): boolean {
  return statusCode === 404 || statusCode === 410;
}

export interface PushPayload {
  title: string;
  body: string;
  /** Page opened when the notification is tapped (same-origin path). */
  url?: string;
  /** Same tag replaces an older notification instead of stacking. */
  tag?: string;
}
