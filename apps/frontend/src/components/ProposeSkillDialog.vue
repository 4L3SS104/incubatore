<script setup lang="ts">
// M2 · "Proponi competenza" (RF-05): aperto da Onboarding e Modifica profilo quando una competenza manca.
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import { reactive, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { catalogErrorKey } from '@/api/catalog-errors';
import { type AdminSkill, listSkillAreas, proposeSkill, type SkillArea } from '@/api/catalog';

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{ initialName?: string }>();
const emit = defineEmits<{ proposed: [skill: AdminSkill] }>();
const { t } = useI18n();

const areas = ref<SkillArea[]>([]);
const form = reactive<{ name: string; areaId: string | null }>({ name: '', areaId: null });
const errors = reactive<{ name: string | null; areaId: string | null }>({ name: null, areaId: null });
const formError = ref<string | null>(null);
const busy = ref(false);
const sent = ref(false);

watch(visible, async (open) => {
  if (!open) return;
  form.name = props.initialName?.trim() ?? '';
  form.areaId = null;
  errors.name = errors.areaId = formError.value = null;
  sent.value = false;
  if (!areas.value.length) {
    try {
      areas.value = await listSkillAreas();
    } catch {
      formError.value = t('catalog.errors.loadFailed');
    }
  }
});

async function submit() {
  errors.name = form.name.trim() ? null : t('catalog.errors.required');
  errors.areaId = form.areaId ? null : t('catalog.errors.required');
  if (errors.name || errors.areaId) {
    document.getElementById(errors.name ? 'propose-name' : 'propose-area')?.focus();
    return;
  }
  busy.value = true;
  formError.value = null;
  try {
    const skill = await proposeSkill(form.name.trim(), form.areaId!);
    sent.value = true;
    emit('proposed', skill);
  } catch (err) {
    formError.value = t(catalogErrorKey(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="t('catalog.propose.title')" :style="{ width: 'min(30rem, 95vw)' }">
    <div aria-live="polite">
      <Message v-if="sent" severity="success" :closable="false">{{ t('catalog.propose.sent') }}</Message>
    </div>

    <form v-if="!sent" class="form" novalidate @submit.prevent="submit">
      <p class="hint">{{ t('catalog.propose.intro') }}</p>
      <div class="field">
        <label for="propose-name">{{ t('catalog.propose.name') }}</label>
        <InputText
          id="propose-name"
          v-model="form.name"
          maxlength="80"
          autofocus
          :invalid="!!errors.name"
          :aria-invalid="errors.name ? true : undefined"
          :aria-describedby="errors.name ? 'propose-name-error' : undefined"
        />
        <small v-if="errors.name" id="propose-name-error" class="error">{{ errors.name }}</small>
      </div>
      <div class="field">
        <label id="propose-area-label" for="propose-area">{{ t('catalog.propose.area') }}</label>
        <Select
          v-model="form.areaId"
          input-id="propose-area"
          label-id="propose-area-label"
          :options="areas"
          option-label="name"
          option-value="id"
          :placeholder="t('catalog.propose.areaPlaceholder')"
          :invalid="!!errors.areaId"
        />
        <small v-if="errors.areaId" class="error">{{ errors.areaId }}</small>
      </div>
      <Message v-if="formError" severity="error" :closable="false">{{ formError }}</Message>
      <div class="actions">
        <Button :label="t('catalog.propose.cancel')" severity="secondary" text @click="visible = false" />
        <Button type="submit" :label="t('catalog.propose.submit')" :loading="busy" />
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
.hint {
  margin: 0;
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
