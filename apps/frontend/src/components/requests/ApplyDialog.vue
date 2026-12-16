<script setup lang="ts">
/** M2 · "Candidati" (RF-10): ruolo già scelto, competenze richieste, messaggio obbligatorio. */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import Textarea from 'primevue/textarea';
import { ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ProjectRole } from '@/api/projects';
import { type Application, applyToRole, REQUEST_LIMITS, requestErrorKey } from '@/api/requests';

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{ role: ProjectRole | null; projectTitle: string }>();
const emit = defineEmits<{ applied: [application: Application] }>();
const { t } = useI18n();
const id = useId();

const message = ref('');
const fieldError = ref<string | null>(null);
const error = ref<string | null>(null);
const busy = ref(false);

watch(visible, (open) => {
  if (!open) return;
  message.value = '';
  fieldError.value = error.value = null;
});

async function send() {
  if (!props.role) return;
  fieldError.value = message.value.trim() ? null : t('requests.errors.MESSAGE_REQUIRED');
  if (fieldError.value) {
    document.getElementById(`${id}-message`)?.focus();
    return;
  }
  busy.value = true;
  error.value = null;
  try {
    emit('applied', await applyToRole(props.role.id, message.value.trim()));
    visible.value = false;
  } catch (err) {
    error.value = t(requestErrorKey(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="t('requests.apply.title', { role: role?.title ?? '' })"
    :style="{ width: 'min(32rem, 95vw)' }"
  >
    <form v-if="role" class="form" novalidate @submit.prevent="send">
      <p class="muted">{{ t('requests.apply.project', { project: projectTitle }) }}</p>
      <div v-if="role.skills.length">
        <h3 class="small-title">{{ t('requests.apply.skills') }}</h3>
        <ul class="skills">
          <li v-for="skill in role.skills" :key="skill.skillId">
            {{ skill.name }} · {{ skill.minLevel ? t(`skillLevel.${skill.minLevel}`) : t('skillLevel.ANY') }}
          </li>
        </ul>
      </div>
      <div class="field">
        <label :for="`${id}-message`">{{ t('requests.apply.message') }}</label>
        <Textarea
          :id="`${id}-message`"
          v-model="message"
          rows="5"
          auto-resize
          :maxlength="REQUEST_LIMITS.messageMax"
          :invalid="!!fieldError"
          :aria-invalid="fieldError ? true : undefined"
          :aria-describedby="`${id}-hint${fieldError ? ` ${id}-error` : ''}`"
          autofocus
        />
        <small :id="`${id}-hint`" class="muted">{{ t('requests.apply.messageHint') }} {{ message.length }}/{{ REQUEST_LIMITS.messageMax }}</small>
        <small v-if="fieldError" :id="`${id}-error`" class="error">{{ fieldError }}</small>
      </div>
      <div aria-live="polite">
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      </div>
      <div class="actions">
        <Button :label="t('requests.cancel')" severity="secondary" text @click="visible = false" />
        <Button type="submit" :label="t('requests.apply.send')" :loading="busy" />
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
label,
.small-title {
  font-weight: 600;
  font-size: var(--nido-fs-md);
  margin: 0 0 0.35rem;
}
.skills {
  margin: 0;
  padding-left: 1.2rem;
}
.muted {
  color: var(--p-text-muted-color);
  margin: 0;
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
