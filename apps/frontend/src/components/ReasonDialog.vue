<script setup lang="ts">
/**
 * Finestra per la motivazione (mappa-pagine M2): rifiuta account, sospendi, rimuovi membro,
 * esci, passa proprietà, elimina progetto. Con `required` il motivo è obbligatorio
 * (il backend lo controlla comunque); senza, è facoltativo.
 */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import Textarea from 'primevue/textarea';
import { ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = withDefaults(
  defineProps<{
    visible: boolean;
    title: string;
    /** Testo sopra il campo: cosa succede confermando. */
    description?: string;
    confirmLabel: string;
    required?: boolean;
    /** Errore arrivato dal backend, mostrato nella finestra. */
    error?: string | null;
    loading?: boolean;
    danger?: boolean;
    maxLength?: number;
  }>(),
  { description: undefined, required: false, error: null, loading: false, danger: true, maxLength: 500 },
);

const emit = defineEmits<{
  'update:visible': [value: boolean];
  confirm: [reason: string | undefined];
}>();

const { t } = useI18n();
const id = useId();
const reason = ref('');
const missing = ref(false);

// Ogni volta che si apre, il campo riparte vuoto.
watch(
  () => props.visible,
  (open) => {
    if (open) {
      reason.value = '';
      missing.value = false;
    }
  },
);

function confirm() {
  const text = reason.value.trim();
  if (props.required && !text) {
    missing.value = true;
    document.getElementById(`${id}-reason`)?.focus();
    return;
  }
  emit('confirm', text || undefined);
}
</script>

<template>
  <Dialog
    :visible="visible"
    modal
    :header="title"
    :style="{ width: 'min(30rem, 95vw)' }"
    @update:visible="(v: boolean) => emit('update:visible', v)"
  >
    <form class="reason-form" novalidate @submit.prevent="confirm">
      <p v-if="description" class="description">{{ description }}</p>
      <!-- Campi in più prima del motivo (es. a chi passare la proprietà, RF-12). -->
      <slot />
      <div class="field">
        <label :for="`${id}-reason`">
          {{ required ? t('reasonDialog.labelRequired') : t('reasonDialog.labelOptional') }}
        </label>
        <Textarea
          :id="`${id}-reason`"
          v-model="reason"
          rows="3"
          :maxlength="maxLength"
          auto-resize
          autofocus
          :required="required"
          :invalid="missing"
          :aria-invalid="missing ? true : undefined"
          :aria-describedby="missing ? `${id}-reason-error` : undefined"
        />
        <small v-if="missing" :id="`${id}-reason-error`" class="error">{{ t('reasonDialog.required') }}</small>
      </div>
      <div aria-live="polite">
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      </div>
      <div class="actions">
        <Button :label="t('reasonDialog.cancel')" severity="secondary" text @click="emit('update:visible', false)" />
        <Button type="submit" :label="confirmLabel" :severity="danger ? 'danger' : undefined" :loading="loading" />
      </div>
    </form>
  </Dialog>
</template>

<style scoped>
.reason-form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.description {
  margin: 0;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
label {
  font-weight: 600;
}
.error {
  color: var(--nido-danger-text);
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
