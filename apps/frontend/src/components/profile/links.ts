import { PROFILE_LIMITS, type ProfileLink } from '@/api/profile';

/** Link da salvare: senza spazi e senza le righe lasciate vuote. */
export function cleanLinks(links: ProfileLink[]): ProfileLink[] {
  return links.map((l) => ({ label: l.label.trim(), url: l.url.trim() })).filter((l) => l.label || l.url);
}

/** Primo problema dei link (chiave di it.json), o null. Stesse regole del backend. */
export function linksError(links: ProfileLink[]): string | null {
  for (const { label, url } of cleanLinks(links)) {
    if (!label) return 'profile.errors.LINK_LABEL_REQUIRED';
    if (!/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(url) || url.length > PROFILE_LIMITS.urlMax) return 'profile.errors.URL_INVALID';
  }
  return null;
}
