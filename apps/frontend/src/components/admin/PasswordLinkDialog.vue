<script setup lang="ts">
/** RF-04 · Link monouso per scegliere la password, da consegnare alla persona. Si vede solo qui: il backend non lo conserva. */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PasswordLink } from '@/api/admin';

const props = defineProps<{ link: PasswordLink | null; name: string }>();
const emit = defineEmits<{ close: [] }>();

const { t } = useI18n();
const id = useId();
const copied = ref<'ok' | 'failed' | null>(null);
const dateFormat = new Intl.DateTimeFormat('it-IT', { dateStyle: 'short', timeStyle: 'short' });
const visible = computed({
  get: () => props.link !== null,
  set: (open: boolean) => {
    if (!open) emit('close');
  },
});
watch(
  () => props.link,
  () => (copied.value = null),
);

async function copy() {
  if (!props.link) return;
  try {
    await navigator.clipboard.writeText(props.link.url);
    copied.value = 'ok';
  } catch {
    // Permesso negato o pagina non in https: si seleziona il testo, così lo si copia a mano.
    (document.getElementById(`${id}-url`) as HTMLInputElement | null)?.select();
    copied.value = 'failed';
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="t('admin.users.linkDialog.title', { name })" :style="{ width: 'min(34rem, 95vw)' }">
    <div v-if="link" class="content">
      <p class="text">{{ t('admin.users.linkDialog.text', { date: dateFormat.format(new Date(link.expiresAt)) }) }}</p>
      <div class="field">
        <label :for="`${id}-url`">{{ t('admin.users.linkDialog.label') }}</label>
        <div class="row">
          <InputText :id="`${id}-url`" :model-value="link.url" readonly class="url" />
          <Button :label="t('admin.users.linkDialog.copy')" @click="copy" />
        </div>
        <small aria-live="polite" class="text">{{ copied ? t(`admin.users.linkDialog.${copied}`) : '' }}</small>
      </div>
      <Message severity="warn" :closable="false">{{ t('admin.users.linkDialog.warning') }}</Message>
      <Button class="close" :label="t('admin.users.linkDialog.close')" severity="secondary" @click="visible = false" />
    </div>
  </Dialog>
</template>

<style scoped>
.content,
.field {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.field {
  gap: 0.35rem;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.url {
  flex: 1 1 14rem;
}
.text {
  margin: 0;
  color: var(--p-text-muted-color);
}
label {
  font-weight: 600;
}
.close {
  align-self: flex-end;
}
</style>
