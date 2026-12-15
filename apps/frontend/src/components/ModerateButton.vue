<script setup lang="ts">
/**
 * RF-16: bottone dell'admin "Nascondi" / "Ripristina" su progetto, profilo o prova, anche senza segnalazioni.
 * Chiede il motivo (va nel log admin). Chi lo usa ricarica il contenuto con l'evento `done`.
 */
import Button from 'primevue/button';
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { hideContent, reportErrorKey, restoreContent, type DirectTarget } from '@/api/reports';
import ReasonDialog from '@/components/ReasonDialog.vue';

const props = withDefaults(
  defineProps<{ targetType: DirectTarget; targetId: string; hidden: boolean; /** Nome del contenuto, per i lettori di schermo. */ name: string; size?: 'small' }>(),
  { size: undefined },
);
const emit = defineEmits<{ done: [] }>();
const { t } = useI18n();

const open = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
/** Esito letto dai lettori di schermo: a vista lo dicono l'avviso e il bottone che cambia. */
const announced = ref('');
// Fissata all'apertura: se `hidden` cambia mentre la finestra si chiude, i testi non devono cambiare.
const action = ref<'hide' | 'restore'>('hide');
const target = computed(() => t(`reports.targets.${props.targetType}`));
const label = computed(() => t(`reports.admin.dialogs.${props.hidden ? 'restore' : 'hide'}.title`, { target: target.value }));

function show() {
  action.value = props.hidden ? 'restore' : 'hide';
  error.value = null;
  open.value = true;
}

async function confirm(reason: string | undefined) {
  if (!reason) return;
  busy.value = true;
  error.value = null;
  try {
    await (action.value === 'hide' ? hideContent : restoreContent)(props.targetType, props.targetId, reason);
    open.value = false;
    announced.value = t(`reports.admin.done.${action.value}`);
    emit('done');
  } catch (err) {
    error.value = t(reportErrorKey(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <span class="moderate">
    <Button
      :label="label"
      :aria-label="`${label}: ${name}`"
      :severity="hidden ? 'secondary' : 'danger'"
      outlined
      :size="size"
      @click="show"
    />
    <span class="sr-only" role="status">{{ announced }}</span>
    <ReasonDialog
      v-model:visible="open"
      :title="t(`reports.admin.dialogs.${action}.title`, { target })"
      :description="t(`reports.admin.dialogs.${action}.description`)"
      :confirm-label="t(`reports.admin.dialogs.${action}.confirm`)"
      required
      :danger="action === 'hide'"
      :error="error"
      :loading="busy"
      @confirm="confirm"
    />
  </span>
</template>

<style scoped>
.moderate {
  display: inline-flex;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
