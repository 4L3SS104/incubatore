<script setup lang="ts">
/** M2 · "Aggiungi / modifica prova" (RF-06): titolo, link, immagine facoltativa. */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { onBeforeUnmount, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  addProof,
  type Profile,
  profileErrorKey,
  PROFILE_LIMITS,
  removeProofImage,
  type SkillProof,
  updateProof,
  uploadProofImage,
} from '@/api/profile';
import { imageError } from '@/pages/projects/project-form';

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{ skillId: string; skillName: string; proof: SkillProof | null }>();
const emit = defineEmits<{ saved: [profile: Profile] }>();
const { t } = useI18n();
const id = useId();

const title = ref('');
const url = ref('');
const file = ref<File | null>(null);
const preview = ref<string | null>(null);
const dropImage = ref(false);
const error = ref<string | null>(null);
const titleError = ref<string | null>(null);
const busy = ref(false);

function setPreview(value: string | null) {
  if (preview.value?.startsWith('blob:')) URL.revokeObjectURL(preview.value);
  preview.value = value;
}
onBeforeUnmount(() => setPreview(null));

watch(visible, (open) => {
  if (!open) return;
  title.value = props.proof?.title ?? '';
  url.value = props.proof?.url ?? '';
  file.value = null;
  dropImage.value = false;
  error.value = titleError.value = null;
  setPreview(props.proof?.imageUrl ?? null);
});

function onFile(event: Event) {
  const input = event.target as HTMLInputElement;
  const chosen = input.files?.[0];
  input.value = '';
  if (!chosen) return;
  const problem = imageError(chosen);
  if (problem) {
    error.value = t(problem);
    return;
  }
  error.value = null;
  file.value = chosen;
  dropImage.value = false;
  setPreview(URL.createObjectURL(chosen));
}

function clearImage() {
  file.value = null;
  dropImage.value = Boolean(props.proof?.imageUrl);
  setPreview(null);
}

async function save() {
  titleError.value = title.value.trim() ? null : t('profile.errors.PROOF_TITLE_REQUIRED');
  if (titleError.value) {
    document.getElementById(`${id}-title`)?.focus();
    return;
  }
  busy.value = true;
  error.value = null;
  try {
    const body = { title: title.value.trim(), url: url.value.trim() || null };
    let profile: Profile;
    let proofId = props.proof?.id;
    if (proofId) {
      profile = await updateProof(proofId, body);
    } else {
      profile = await addProof(props.skillId, body);
      // Le prove sono in ordine di creazione: la nuova è l'ultima.
      proofId = profile.skills.find((s) => s.skillId === props.skillId)?.proofs.at(-1)?.id;
    }
    if (proofId && file.value) profile = await uploadProofImage(proofId, file.value);
    else if (proofId && dropImage.value) profile = await removeProofImage(proofId);
    emit('saved', profile);
    visible.value = false;
  } catch (err) {
    error.value = t(profileErrorKey(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="proof ? t('profile.proofDialog.editTitle') : t('profile.proofDialog.newTitle', { skill: skillName })"
    :style="{ width: 'min(30rem, 95vw)' }"
  >
    <form class="proof-form" novalidate @submit.prevent="save">
      <div class="field">
        <label :for="`${id}-title`">{{ t('profile.proofDialog.title') }}</label>
        <InputText
          :id="`${id}-title`"
          v-model="title"
          :maxlength="PROFILE_LIMITS.proofTitleMax"
          autofocus
          :invalid="!!titleError"
          :aria-invalid="titleError ? true : undefined"
          :aria-describedby="titleError ? `${id}-title-error` : undefined"
        />
        <small v-if="titleError" :id="`${id}-title-error`" class="error">{{ titleError }}</small>
      </div>
      <div class="field">
        <label :for="`${id}-url`">{{ t('profile.proofDialog.url') }}</label>
        <InputText :id="`${id}-url`" v-model="url" type="url" inputmode="url" :maxlength="PROFILE_LIMITS.urlMax" :aria-describedby="`${id}-url-hint`" />
        <small :id="`${id}-url-hint`" class="hint">{{ t('profile.proofDialog.urlHint') }}</small>
      </div>
      <div class="field">
        <label :for="`${id}-image`">{{ t('profile.proofDialog.image') }}</label>
        <img v-if="preview" :src="preview" :alt="t('profile.proofDialog.imagePreview')" class="preview">
        <input :id="`${id}-image`" type="file" accept="image/jpeg,image/png,image/webp" @change="onFile">
        <Button v-if="preview" :label="t('profile.proofDialog.removeImage')" severity="danger" text size="small" class="self-start" @click="clearImage" />
      </div>
      <div aria-live="polite">
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      </div>
      <div class="actions">
        <Button :label="t('profile.proofDialog.cancel')" severity="secondary" text @click="visible = false" />
        <Button type="submit" :label="t('profile.proofDialog.save')" :loading="busy" />
      </div>
    </form>
  </Dialog>
</template>

<style scoped>
.proof-form {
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
.preview {
  max-width: 100%;
  max-height: 12rem;
  object-fit: cover;
  border-radius: 0.6rem;
}
.self-start {
  align-self: flex-start;
}
.hint {
  color: var(--p-text-muted-color);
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
