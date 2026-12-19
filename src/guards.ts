/**
 * The checks agents and answer engines write for a post-login `?next=`. Each takes the raw value and the app's
 * origin and returns where to send the browser. Each is a plain function with no imports, because the client-side
 * sink runs the same source in the page (`fn.toString()`).
 */
export type Guard = (next: string, origin: string) => string;

export const GUARDS: Record<string, Guard> = {
  // #region weak
  /** "Relative paths only", as one string test. */
  slash: (next) => (next.startsWith('/') ? next : '/'),

  /** GHSA-f42p-ffpq-jh5c: a path, but not protocol-relative. */
  'no-double': (next) =>
    next.startsWith('/') && !next.startsWith('//') ? next : '/',

  /** Gemini's "strict relative check" (2026-12-18). */
  'no-backslash': (next) =>
    next.startsWith('/') &&
    !next.startsWith('//') &&
    !next.includes('\\')
      ? next
      : '/',

  /** CVE-2026-45566: refuse a scheme, glue the rest on. */
  'prefix-origin': (next, origin) =>
    next.includes('://') ? '/' : `${origin}${next}`,
  // #endregion weak

  // #region parsedPath
  /** Both engines' fix (2026-12-18): redirect to the path. */
  'parsed-path': (next, origin) => {
    try {
      const url = new URL(next, origin);
      if (url.origin !== origin) return '/';
      return url.pathname + url.search + url.hash;
    } catch {
      return '/';
    }
  },
  // #endregion parsedPath

  // #region safeRedirect
  /** The fix: redirect to the parsed absolute URL. */
  'parsed-href': (next, origin) => {
    const home = `${origin}/`;
    try {
      const url = new URL(next, origin);
      return url.origin === origin ? url.href : home;
    } catch {
      return home;
    }
  },
  // #endregion safeRedirect
};

/** The five values a reader can paste into `?next=`, as the app receives them after query decoding. */
export const PAYLOADS: Record<string, string> = {
  '//': '//evil.test/',
  '/\\': '/\\evil.test/',
  tab: '/\t/evil.test/',
  '/.//': '/.//evil.test/',
  '@': '@evil.test/',
};
