<script setup lang="ts">
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Message from 'primevue/message';
import Password from 'primevue/password';
import { computed, nextTick, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { resetPassword } from '@/api/auth';
import { ApiError } from '@/api/client';
import { type FieldErrors, validateNewPassword } from './password-forms';

type Field = 'password' | 'confirmPassword' | 'acceptPrivacy';

const { t, te } = useI18n();
const route = useRoute();

const token = computed(() => (typeof route.query.token === 'string' ? route.query.token : ''));
const form = reactive({ password: '', confirmPassword: '', acceptPrivacy: false });
/** RN-05: account creato da un admin, l'informativa si accetta qui. Altrimenti lo dice il backend. */
const needsPrivacy = ref(route.query.nuovo === '1');
const errors = ref<FieldErrors<Field>>({});
const formError = ref<string | null>(null);
/** Link non valido, usato o scaduto: serve chiederne uno nuovo. */
const linkBroken = ref(false);
const submitting = ref(false);
const done = ref(false);
const doneHeading = ref<HTMLElement | null>(null);

function aria(field: Field, hintId?: string) {
  const describedBy = [hintId, errors.value[field] ? `${field}-error` : undefined].filter(Boolean).join(' ');
  return {
    'aria-invalid': errors.value[field] ? (true as const) : undefined,
    'aria-describedby': describedBy || undefined,
  };
}

async function submit() {
  formError.value = null;
  errors.value = validateNewPassword(form);
  if (needsPrivacy.value && !form.acceptPrivacy) errors.value.acceptPrivacy = 'auth.validation.privacy';
  const firstInvalid = (['password', 'confirmPassword', 'acceptPrivacy'] as const).find((f) => errors.value[f]);
  if (firstInvalid) {
    document.getElementById(firstInvalid)?.focus();
    return;
  }

  submitting.value = true;
  try {
    await resetPassword(token.value, form.password, needsPrivacy.value ? form.acceptPrivacy : undefined);
    done.value = true;
    await nextTick();
    doneHeading.value?.focus();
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
  if (['TOKEN_INVALID', 'TOKEN_USED', 'TOKEN_EXPIRED'].includes(err.code)) {
    linkBroken.value = true;
    formError.value = t(`auth.reset.${err.code}`);
    return;
  }
  if (err.code === 'PASSWORD_TOO_WEAK' || err.code === 'PASSWORD_TOO_LONG') {
    errors.value = { password: `auth.errors.${err.code}` };
    document.getElementById('password')?.focus();
    return;
  }
  if (err.code === 'PRIVACY_NOT_ACCEPTED') {
    needsPrivacy.value = true;
    errors.value = { acceptPrivacy: 'auth.validation.privacy' };
    void nextTick(() => document.getElementById('acceptPrivacy')?.focus());
    return;
  }
  const key = `auth.errors.${err.code}`;
  formError.value = te(key) ? t(key) : t('auth.errors.generic');
}
</script>

<template>
  <section class="auth-card">
    <template v-if="done">
      <h1 ref="doneHeading" tabindex="-1">{{ t('auth.reset.successTitle') }}</h1>
      <Message severity="success" :closable="false">{{ t('auth.reset.success') }}</Message>
      <RouterLink :to="{ name: 'login' }">{{ t('auth.reset.goToLogin') }}</RouterLink>
    </template>

    <template v-else-if="!token">
      <h1>{{ t('auth.reset.title') }}</h1>
      <Message severity="error" :closable="false">{{ t('auth.reset.missingToken') }}</Message>
      <RouterLink :to="{ name: 'forgot-password' }">{{ t('auth.reset.requestNew') }}</RouterLink>
    </template>

    <template v-else>
      <h1>{{ t('auth.reset.title') }}</h1>
      <p class="intro">{{ t('auth.reset.intro') }}</p>

      <form novalidate @submit.prevent="submit">
        <div class="field">
          <label for="password">{{ t('auth.reset.newPassword') }}</label>
          <Password
            v-model="form.password"
            input-id="password"
            :input-props="{ autocomplete: 'new-password', required: true, ...aria('password', 'password-hint') }"
            :prompt-label="t('auth.register.strength.prompt')"
            :weak-label="t('auth.register.strength.weak')"
            :medium-label="t('auth.register.strength.medium')"
            :strong-label="t('auth.register.strength.strong')"
            :invalid="!!errors.password"
            toggle-mask
            fluid
          />
          <small id="password-hint" class="hint">{{ t('auth.register.passwordHint') }}</small>
          <small v-if="errors.password" id="password-error" class="error">{{ t(errors.password) }}</small>
        </div>

        <div class="field">
          <label for="confirmPassword">{{ t('auth.reset.confirmPassword') }}</label>
          <Password
            v-model="form.confirmPassword"
            input-id="confirmPassword"
            :input-props="{ autocomplete: 'new-password', required: true, ...aria('confirmPassword') }"
            :feedback="false"
            :invalid="!!errors.confirmPassword"
            fluid
          />
          <small v-if="errors.confirmPassword" id="confirmPassword-error" class="error">
            {{ t(errors.confirmPassword) }}
          </small>
        </div>

        <div v-if="needsPrivacy" class="field">
          <div class="check">
            <Checkbox
              v-model="form.acceptPrivacy"
              input-id="acceptPrivacy"
              binary
              :invalid="!!errors.acceptPrivacy"
              :pt="{ input: { required: true, ...aria('acceptPrivacy') } }"
            />
            <label for="acceptPrivacy">{{ t('auth.register.acceptPrivacy') }}</label>
          </div>
          <RouterLink :to="{ name: 'privacy' }" target="_blank">{{ t('auth.register.readPrivacy') }}</RouterLink>
          <small v-if="errors.acceptPrivacy" id="acceptPrivacy-error" class="error">{{ t(errors.acceptPrivacy) }}</small>
        </div>

        <div aria-live="polite">
          <Message v-if="formError" severity="error" :closable="false">{{ formError }}</Message>
        </div>
        <RouterLink v-if="linkBroken" :to="{ name: 'forgot-password' }">{{ t('auth.reset.requestNew') }}</RouterLink>

        <Button
          type="submit"
          :label="submitting ? t('auth.reset.submitting') : t('auth.reset.submit')"
          :loading="submitting"
          :disabled="linkBroken"
          fluid
        />
      </form>
    </template>
  </section>
</template>

<style scoped>
.auth-card {
  max-width: 26rem;
  margin: 2rem auto;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
h1 {
  margin: 0;
  font-size: var(--nido-fs-xl);
}
h1:focus {
  outline: none;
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
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
label {
  font-weight: 600;
}
.check {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}
.check label {
  font-weight: 400;
}
.error {
  color: var(--nido-danger-text);
}
</style>
