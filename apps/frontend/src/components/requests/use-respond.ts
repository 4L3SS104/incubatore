import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { requestErrorKey } from '@/api/requests';

/**
 * Stato della modale "Rispondi" (accetta / rifiuta con messaggio) condiviso da Casella e dettaglio progetto.
 * `open` prepara la risposta; `confirm` la esegue e chiude la modale se va a buon fine.
 */
export function useRespond(onDone: () => void | Promise<void>) {
  const { t } = useI18n();
  const visible = ref(false);
  const title = ref('');
  const accept = ref(true);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const done = ref<string | null>(null);
  let action: ((message: string | null) => Promise<unknown>) | null = null;

  function open(options: { title: string; accept: boolean; run: (message: string | null) => Promise<unknown>; doneText: string }) {
    title.value = options.title;
    accept.value = options.accept;
    action = options.run;
    error.value = null;
    done.value = null;
    doneText = options.doneText;
    visible.value = true;
  }
  let doneText = '';

  async function confirm(message: string | null) {
    if (!action) return;
    loading.value = true;
    error.value = null;
    try {
      await action(message);
      visible.value = false;
      done.value = doneText;
      await onDone();
    } catch (err) {
      error.value = t(requestErrorKey(err));
    } finally {
      loading.value = false;
    }
  }

  return { visible, title, accept, loading, error, done, open, confirm };
}
