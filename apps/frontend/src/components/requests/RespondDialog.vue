<script setup lang="ts">
/** M2 · "Rispondi a candidatura / invito": Accetta o Rifiuta con messaggio facoltativo. */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import Textarea from 'primevue/textarea';
import { ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { REQUEST_LIMITS } from '@/api/requests';

const visible = defineModel<boolean>('visible', { required: true });
defineProps<{ title: string; accept: boolean; loading?: boolean; error?: string | null }>();
const emit = defineEmits<{ confirm: [message: string | null] }>();
const { t } = useI18n();
const id = useId();
const message = ref('');

watch(visible, (open) => {
  if (open) message.value = '';
});
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="title" :style="{ width: 'min(30rem, 95vw)' }">
    <form class="form" novalidate @submit.prevent="emit('confirm', message.trim() || null)">
      <div class="field">
        <label :for="`${id}-message`">{{ t('requests.respond.message') }}</label>
        <Textarea :id="`${id}-message`" v-model="message" rows="3" auto-resize :maxlength="REQUEST_LIMITS.responseMax" autofocus />
      </div>
      <div aria-live="polite">
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      </div>
      <div class="actions">
        <Button :label="t('requests.cancel')" severity="secondary" text @click="visible = false" />
        <Button
          type="submit"
          :label="accept ? t('requests.accept') : t('requests.reject')"
          :severity="accept ? undefined : 'danger'"
          :loading="loading"
        />
      </div>
    </form>
  </Dialog>
</template>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
label {
  font-weight: 600;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
