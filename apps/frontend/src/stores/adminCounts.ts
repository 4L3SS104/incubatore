import { defineStore } from 'pinia';
import { ref } from 'vue';
import { type AdminCounts, getAdminCounts } from '@/api/admin';

/**
 * Contatori delle cose in attesa nel menu admin (RF-02).
 * Le pagine che cambiano qualcosa (approvazioni, proposte, segnalazioni) chiamano `refresh()`.
 */
export const useAdminCountsStore = defineStore('adminCounts', () => {
  const counts = ref<AdminCounts | null>(null);

  async function refresh() {
    try {
      counts.value = await getAdminCounts();
    } catch {
      // I contatori sono solo un aiuto: se non arrivano, il menu funziona lo stesso.
    }
  }

  return { counts, refresh };
});
