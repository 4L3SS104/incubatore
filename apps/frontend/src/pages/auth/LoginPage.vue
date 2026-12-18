<script setup lang="ts">
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Password from 'primevue/password';
import { reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { resendVerification } from '@/api/auth';
import { ApiError } from '@/api/client';
import { afterLogin } from '@/router/guard';
import { useAuthStore } from '@/stores/auth';
import { type FieldErrors, validateLogin } from './password-forms';

type Field = 'email' | 'password';

const { t, te } = useI18n();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const form = reactive({ email: '', password: '' });
const errors = ref<FieldErrors<Field>>({});
const formError = ref<string | null>(null);
const formReason = ref<string | null>(null);
const submitting = ref(false);

/** Email non verificata: si offre il nuovo invio del link (RF-01). */
const canResend = ref(false);
const resending = ref(false);
const resent = ref(false);

function aria(field: Field) {
  return {
    'aria-invalid': errors.value[field] ? (true as const) : undefined,
    'aria-describedby': errors.value[field] ? `${field}-error` : undefined,
  };
}

async function submit() {
  formError.value = null;
  formReason.value = null;
  canResend.value = false;
  resent.value = false;
  errors.value = validateLogin(form);
  const firstInvalid = (['email', 'password'] as const).find((f) => errors.value[f]);
  if (firstInvalid) {
    document.getElementById(firstInvalid)?.focus();
    return;
  }

  submitting.value = true;
  try {
    const user = await auth.login(form.email.trim(), form.password);
    await router.replace(afterLogin(user, route.query.redirect));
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
  const key = `auth.errors.${err.code}`;
  formError.value = te(key) ? t(key) : t(err.status === 400 ? 'auth.errors.invalidData' : 'auth.errors.generic');
  // Il motivo scritto dall'admin (rifiuto o sospensione) si mostra così com'è.
  if (err.reason) formReason.value = t('auth.loginPage.reason', { reason: err.reason });
  if (err.code === 'EMAIL_NOT_VERIFIED') canResend.value = true;
  if (err.code === 'INVALID_CREDENTIALS') {
    form.password = '';
    document.getElementById('password')?.focus();
  }
}

async function resend() {
  resending.value = true;
  try {
    await resendVerification(form.email.trim());
  } catch {
    // Stessa risposta in ogni caso: non si scopre se l'email esiste.
  } finally {
    resending.value = false;
    resent.value = true;
  }
}
</script>

<template>
  <section class="auth-card">
    <h1>{{ t('auth.loginPage.title') }}</h1>
    <p class="intro">{{ t('auth.loginPage.intro') }}</p>

    <form novalidate @submit.prevent="submit">
      <div class="field">
        <label for="email">{{ t('auth.email') }}</label>
        <InputText
          id="email"
          v-model="form.email"
          type="email"
          inputmode="email"
          autocomplete="username"
          required
          fluid
          :invalid="!!errors.email"
          v-bind="aria('email')"
        />
        <small v-if="errors.email" id="email-error" class="error">{{ t(errors.email) }}</small>
      </div>

      <div class="field">
        <div class="label-row">
          <label for="password">{{ t('auth.password') }}</label>
          <RouterLink :to="{ name: 'forgot-password' }">{{ t('auth.loginPage.forgot') }}</RouterLink>
        </div>
        <Password
          v-model="form.password"
          input-id="password"
          :input-props="{ autocomplete: 'current-password', required: true, ...aria('password') }"
          :feedback="false"
          toggle-mask
          :invalid="!!errors.password"
          fluid
        />
        <small v-if="errors.password" id="password-error" class="error">{{ t(errors.password) }}</small>
      </div>

      <div aria-live="polite">
        <Message v-if="formError" severity="error" :closable="false">
          <p class="message-line">{{ formError }}</p>
          <p v-if="formReason" class="message-line">{{ formReason }}</p>
        </Message>
        <Message v-if="resent" severity="success" :closable="false" class="resent">
          {{ t('auth.verify.resent') }}
        </Message>
      </div>

      <Button
        v-if="canResend && !resent"
        type="button"
        severity="secondary"
        :label="resending ? t('auth.verify.resending') : t('auth.loginPage.resendVerification')"
        :loading="resending"
        fluid
        @click="resend"
      />

      <Button
        type="submit"
        :label="submitting ? t('auth.loginPage.submitting') : t('auth.loginPage.submit')"
        :loading="submitting"
        fluid
      />
    </form>

    <p class="switch">
      {{ t('auth.loginPage.noAccount') }}
      <RouterLink :to="{ name: 'register' }">{{ t('auth.loginPage.goToRegister') }}</RouterLink>
    </p>
    <p class="switch">
      <RouterLink :to="{ name: 'privacy' }">{{ t('privacy.title') }}</RouterLink>
    </p>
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
.intro {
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
.label-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 0.5rem;
}
label {
  font-weight: 600;
}
.error {
  color: var(--nido-danger-text);
}
.message-line {
  margin: 0;
}
.resent {
  margin-top: 0.5rem;
}
.switch {
  margin: 0;
  text-align: center;
}
</style>
