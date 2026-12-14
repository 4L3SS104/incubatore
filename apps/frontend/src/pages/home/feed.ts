import { ref } from 'vue';
import type { FeedPage, ProjectCard } from '@/api/projects';

/**
 * Stato del feed a scroll infinito (U2): 10 progetti alla volta con il cursore del backend.
 * Una sola richiesta alla volta; quando `nextCursor` è null il feed è finito.
 */
export function useFeed(fetchPage: (cursor: string | null) => Promise<FeedPage>) {
  const items = ref<ProjectCard[]>([]);
  const cursor = ref<string | null>(null);
  const done = ref(false);
  const loading = ref(false);
  const failed = ref(false);
  /** Quanti progetti ha portato l'ultima pagina (per l'annuncio al lettore di schermo). */
  const lastLoaded = ref(0);

  async function loadMore(): Promise<void> {
    if (loading.value || done.value) return;
    loading.value = true;
    failed.value = false;
    try {
      const page = await fetchPage(cursor.value);
      // Niente doppioni se una pagina arriva due volte.
      const seen = new Set(items.value.map((p) => p.id));
      const fresh = page.items.filter((p) => !seen.has(p.id));
      items.value.push(...fresh);
      lastLoaded.value = fresh.length;
      cursor.value = page.nextCursor;
      done.value = page.nextCursor === null;
    } catch {
      failed.value = true;
    } finally {
      loading.value = false;
    }
  }

  function reset() {
    items.value = [];
    cursor.value = null;
    done.value = false;
    failed.value = false;
    lastLoaded.value = 0;
  }

  return { items, done, loading, failed, lastLoaded, loadMore, reset };
}
