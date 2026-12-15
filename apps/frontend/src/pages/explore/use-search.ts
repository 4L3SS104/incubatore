import { ref, type Ref } from 'vue';
import type { SearchPage } from '@/api/search';

/**
 * Stato di una scheda di Esplora (Persone RF-13, Progetti e Ruoli RF-14): risultati, totale, caricamento, errore.
 * Generico: `T` è il tipo di un risultato, `F` quello dei filtri della scheda.
 * Vale sempre l'ultima ricerca: se l'utente cambia filtro mentre una richiesta è in corso,
 * la risposta vecchia (o il suo errore) che arriva dopo si ignora.
 */
export function useSearch<T, F>(fetchPage: (q: string, filters: F) => Promise<SearchPage<T>>) {
  const items = ref([]) as Ref<T[]>;
  const total = ref(0);
  const loading = ref(false);
  const failed = ref(false);
  /** Numero dell'ultima ricerca partita: una risposta con un numero diverso è vecchia. */
  let latest = 0;

  async function load(q: string, filters: F): Promise<void> {
    const mine = ++latest;
    loading.value = true;
    failed.value = false;
    try {
      const page = await fetchPage(q, filters);
      if (mine !== latest) return;
      items.value = page.items;
      total.value = page.total;
    } catch {
      if (mine !== latest) return;
      items.value = [];
      total.value = 0;
      failed.value = true;
    } finally {
      if (mine === latest) loading.value = false;
    }
  }

  return { items, total, loading, failed, load };
}

/** Nuovi filtri: cambiare un filtro riporta a pagina 1, cambiare solo la pagina la tiene. */
export function changeFilters<F extends { page: number }>(current: F, patch: Partial<F>): F {
  return { ...current, ...patch, page: patch.page ?? 1 };
}
