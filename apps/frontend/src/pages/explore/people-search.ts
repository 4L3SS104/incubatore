import { ref } from 'vue';
import type { PeoplePage, PersonResult } from '@/api/search';
import type { PeopleFilters } from './explore-query';

/**
 * Stato della scheda Persone di Esplora (RF-13): risultati, totale, caricamento, errore.
 * Vale sempre l'ultima ricerca: se l'utente cambia filtro mentre una richiesta è in corso,
 * la risposta vecchia (o il suo errore) che arriva dopo si ignora.
 */
export function usePeopleSearch(fetchPage: (q: string, filters: PeopleFilters) => Promise<PeoplePage>) {
  const items = ref<PersonResult[]>([]);
  const total = ref(0);
  const loading = ref(false);
  const failed = ref(false);
  /** Numero dell'ultima ricerca partita: una risposta con un numero diverso è vecchia. */
  let latest = 0;

  async function load(q: string, filters: PeopleFilters): Promise<void> {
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
export function changeFilters(current: PeopleFilters, patch: Partial<PeopleFilters>): PeopleFilters {
  return { ...current, ...patch, page: patch.page ?? 1 };
}
