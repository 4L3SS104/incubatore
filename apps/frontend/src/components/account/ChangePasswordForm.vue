<script setup lang="ts">
import Button from 'primevue/button';
import Message from 'primevue/message';
import Password from 'primevue/password';
import { reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { changePassword } from '@/api/auth';
import { ApiError } from '@/api/client';
import { type FieldErrors, validateNewPassword } from '@/pages/auth/password-forms';
import { useAuthStore } from '@/stores/auth';

/** Modifica profilo › Account (RF-04): cambio password da utente loggato. */
type Field = 'current' | 'password' | 'confirmPassword';

const { t, te } = useI18n();
const auth = useAuthStore();

const form = reactive({ current: '', password: '', confirmPassword: '' });
const errors = ref<FieldErrors<Field>>({});
const formError = ref<string | null>(null);
const success = ref(false);
const submitting = ref(false);

function aria(field: Field, hintId?: string) {
  const describedBy = [hintId, errors.value[field] ? `cp-${field}-error` : undefined].filter(Boolean).join(' ');
  return {
    'aria-invalid': errors.value[field] ? (true as const) : undefined,
    'aria-describedby': describedBy || undefined,
  };
}

async function submit() {
  formError.value = null;
  success.value = false;
  errors.value = {
    ...(form.current ? {} : { current: 'auth.validation.required' }),
    ...validateNewPassword(form),
  };
  const firstInvalid = (['current', 'password', 'confirmPassword'] as const).find((f) => errors.value[f]);
  if (firstInvalid) {
    document.getElementById(`cp-${firstInvalid}`)?.focus();
    return;
  }

  submitting.value = true;
  try {
    const { accessToken } = await changePassword(form.current, form.password);
    auth.setAccessToken(accessToken);
    Object.assign(form, { current: '', password: '', confirmPassword: '' });
    success.value = true;
  } catch (err) {
    handleError(err);
  } finally {
    submitting.value = false;
  }
}

function handleError(err: unknown) {
  if (!(err instanceof ApiError)) {
    formError.value = t('auth.errors.generic');
    return;
  }
  if (err.code === 'CURRENT_PASSWORD_WRONG') {
    errors.value = { current: 'auth.errors.CURRENT_PASSWORD_WRONG' };
    document.getElementById('cp-current')?.focus();
    return;
  }
  if (err.code === 'PASSWORD_TOO_WEAK' || err.code === 'PASSWORD_TOO_LONG') {
    errors.value = { password: `auth.errors.${err.code}` };
    document.getElementById('cp-password')?.focus();
    return;
  }
  const key = `auth.errors.${err.code}`;
  formError.value = te(key) ? t(key) : t('auth.errors.generic');
}
</script>

<template>
  <section class="change-password" aria-labelledby="cp-title">
    <h2 id="cp-title">{{ t('auth.changePassword.title') }}</h2>
    <p class="intro">{{ t('auth.changePassword.intro') }}</p>

    <form novalidate @submit.prevent="submit">
      <div class="field">
        <label for="cp-current">{{ t('auth.changePassword.current') }}</label>
        <Password
          v-model="form.current"
          input-id="cp-current"
          :input-props="{ autocomplete: 'current-password', required: true, ...aria('current') }"
          :feedback="false"
          toggle-mask
          :invalid="!!errors.current"
          fluid
        />
        <small v-if="errors.current" id="cp-current-error" class="error">{{ t(errors.current) }}</small>
      </div>

      <div class="field">
        <label for="cp-password">{{ t('auth.changePassword.new') }}</label>
        <Password
          v-model="form.password"
          input-id="cp-password"
          :input-props="{ autocomplete: 'new-password', required: true, ...aria('password', 'cp-password-hint') }"
          :prompt-label="t('auth.register.strength.prompt')"
          :weak-label="t('auth.register.strength.weak')"
          :medium-label="t('auth.register.strength.medium')"
          :strong-label="t('auth.register.strength.strong')"
          :invalid="!!errors.password"
          toggle-mask
          fluid
        />
        <small id="cp-password-hint" class="hint">{{ t('auth.register.passwordHint') }}</small>
        <small v-if="errors.password" id="cp-password-error" class="error">{{ t(errors.password) }}</small>
      </div>

      <div class="field">
        <label for="cp-confirmPassword">{{ t('auth.changePassword.confirm') }}</label>
        <Password
          v-model="form.confirmPassword"
          input-id="cp-confirmPassword"
          :input-props="{ autocomplete: 'new-password', required: true, ...aria('confirmPassword') }"
          :feedback="false"
          :invalid="!!errors.confirmPassword"
          fluid
        />
        <small v-if="errors.confirmPassword" id="cp-confirmPassword-error" class="error">
          {{ t(errors.confirmPassword) }}
        </small>
      </div>

      <div aria-live="polite">
        <Message v-if="formError" severity="error" :closable="false">{{ formError }}</Message>
        <Message v-if="success" severity="success" :closable="false">{{ t('auth.changePassword.success') }}</Message>
      </div>

      <Button
        type="submit"
        :label="submitting ? t('auth.changePassword.submitting') : t('auth.changePassword.submit')"
        :loading="submitting"
      />
    </form>
  </section>
</template>

<style scoped>
.change-password {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 30rem;
}
h2 {
  margin: 0;
  font-size: var(--nido-fs-lg);
}
.intro,
.hint {
  margin: 0;
  color: var(--p-text-muted-color);
}
form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  align-items: stretch;
}
form > button {
  align-self: flex-start;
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
</style>
