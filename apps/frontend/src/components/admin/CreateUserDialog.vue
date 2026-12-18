<script setup lang="ts">
/** RF-03 · L'admin crea un account già attivo. La password la sceglie la persona, con il link che arriva nella risposta. */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Select from 'primevue/select';
import { computed, reactive, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { createUser, type CreatedAccount, USER_ROLES, type UserRole } from '@/api/admin';
import { ApiError } from '@/api/client';
import { isValidEmail } from '@/pages/auth/register-form';

const visible = defineModel<boolean>('visible', { required: true });
const emit = defineEmits<{ created: [account: CreatedAccount] }>();

const { t, te } = useI18n();
const id = useId();
const form = reactive({ firstName: '', lastName: '', email: '', role: 'STUDENTE' as UserRole });
const errors = ref<Partial<Record<'firstName' | 'lastName' | 'email', string>>>({});
const formError = ref<string | null>(null);
const busy = ref(false);
const roleOptions = computed(() => USER_ROLES.map((value) => ({ value, label: t(`admin.users.roles.${value}`) })));

watch(visible, (open) => {
  if (!open) return;
  Object.assign(form, { firstName: '', lastName: '', email: '', role: 'STUDENTE' });
  errors.value = {};
  formError.value = null;
});

const FIELDS = ['firstName', 'lastName', 'email'] as const;

async function submit() {
  formError.value = null;
  errors.value = {};
  for (const field of FIELDS) if (!form[field].trim()) errors.value[field] = 'auth.validation.required';
  if (!errors.value.email && !isValidEmail(form.email)) errors.value.email = 'auth.validation.email';
  const firstInvalid = FIELDS.find((f) => errors.value[f]);
  if (firstInvalid) {
    document.getElementById(`${id}-${firstInvalid}`)?.focus();
    return;
  }
  busy.value = true;
  try {
    const account = await createUser({ ...form });
    visible.value = false;
    emit('created', account);
  } catch (err) {
    const key = err instanceof ApiError ? `admin.errors.${err.code}` : '';
    formError.value = key && te(key) ? t(key) : t('admin.errors.generic');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="t('admin.users.createDialog.title')" :style="{ width: 'min(30rem, 95vw)' }">
    <form class="form" novalidate @submit.prevent="submit">
      <p class="text">{{ t('admin.users.createDialog.text') }}</p>
      <div v-for="field in FIELDS" :key="field" class="field">
        <label :for="`${id}-${field}`">{{ t(`auth.register.${field}`) }}</label>
        <InputText
          :id="`${id}-${field}`"
          v-model="form[field]"
          :type="field === 'email' ? 'email' : 'text'"
          autocomplete="off"
          required
          :invalid="!!errors[field]"
          :aria-invalid="errors[field] ? true : undefined"
          :aria-describedby="errors[field] ? `${id}-${field}-error` : undefined"
        />
        <small v-if="errors[field]" :id="`${id}-${field}-error`" class="error">{{ t(errors[field]!) }}</small>
      </div>
      <div class="field">
        <label :id="`${id}-role-label`" :for="`${id}-role`">{{ t('admin.users.roleDialog.label') }}</label>
        <Select
          v-model="form.role"
          :input-id="`${id}-role`"
          :aria-labelledby="`${id}-role-label`"
          :options="roleOptions"
          option-label="label"
          option-value="value"
        />
      </div>
      <div aria-live="polite">
        <Message v-if="formError" severity="error" :closable="false">{{ formError }}</Message>
      </div>
      <div class="actions">
        <Button :label="t('reasonDialog.cancel')" severity="secondary" text @click="visible = false" />
        <Button type="submit" :label="t('admin.users.createDialog.confirm')" :loading="busy" />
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
.text {
  margin: 0;
  color: var(--p-text-muted-color);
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
