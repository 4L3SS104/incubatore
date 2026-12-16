<script setup lang="ts">
/** "Messaggio": apre la chat con la persona (o quella che c'è già) e ci porta dentro. */
import Button from 'primevue/button';
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { openConversation } from '@/api/chat';
import { ApiError } from '@/api/client';

const props = defineProps<{ userId: string }>();
const { t, te } = useI18n();
const router = useRouter();
const busy = ref(false);
const error = ref<string | null>(null);

async function open() {
  busy.value = true;
  error.value = null;
  try {
    const conversation = await openConversation(props.userId);
    await router.push({ name: 'chat-thread', params: { id: conversation.id } });
  } catch (e) {
    const key = e instanceof ApiError && e.codes[0] ? `chat.errors.${e.codes[0]}` : '';
    error.value = te(key) ? t(key) : t('chat.errors.open');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <span class="message-button">
    <Button :label="t('chat.messageButton')" severity="secondary" :loading="busy" @click="open" />
    <small v-if="error" class="error" role="alert">{{ error }}</small>
  </span>
</template>

<style scoped>
.message-button {
  display: inline-flex;
  flex-direction: column;
  gap: 4px;
}
.error {
  color: var(--nido-danger-text);
  font-size: var(--nido-fs-sm);
}
</style>
