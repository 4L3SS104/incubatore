<script setup lang="ts">
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import { onMounted, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { type AccountStatus, resendVerification, verifyEmail } from '@/api/auth';
import { ApiError } from '@/api/client';
import { isValidEmail } from './register-form';

type State = 'loading' | 'verified' | 'expired' | 'used' | 'invalid' | 'error';

const { t } = useI18n();
const route = useRoute();

const state = ref<State>('loading');
const accountStatus = ref<AccountStatus | null>(null);

const email = ref('');
const emailError = ref<string | null>(null);
const resending = ref(false);
const resent = ref(false);

onMounted(async () => {
  const token = typeof route.query.token === 'string' ? route.query.token : '';
  if (!token) {
    state.value = 'invalid';
    return;
  }
  try {
    const res = await verifyEmail(token);
    accountStatus.value = res.status;
    state.value = 'verified';
  } catch (err) {
    state.value = stateFromError(err);
  }
});

function stateFromError(err: unknown): State {
  if (!(err instanceof ApiError)) return 'error';
  if (err.code === 'TOKEN_EXPIRED') return 'expired';
  if (err.code === 'TOKEN_USED') return 'used';
  // 400 senza codice: token di formato non valido (validazione del DTO).
  if (err.code === 'TOKEN_INVALID' || err.status === 400) return 'invalid';
  return 'error';
}

async function resend() {
  emailError.value = null;
  if (!isValidEmail(email.value)) {
    emailError.value = t(email.value.trim() ? 'auth.validation.email' : 'auth.validation.required');
    document.getElementById('resend-email')?.focus();
    return;
  }
  resending.value = true;
  try {
    await resendVerification(email.value.trim());
    resent.value = true;
  } catch {
    emailError.value = t('auth.errors.generic');
  } finally {
    resending.value = false;
  }
}
</script>

<template>
  <section class="auth-card">
    <h1>{{ t('auth.verify.title') }}</h1>

    <div aria-live="polite">
      <div v-if="state === 'loading'" class="loading">
        <ProgressSpinner style="width: 2rem; height: 2rem" stroke-width="6" aria-hidden="true" />
        <span>{{ t('auth.verify.loading') }}</span>
      </div>

      <template v-else-if="state === 'verified'">
        <Message severity="success" :closable="false">
          <strong>{{ t('auth.verify.successTitle') }}.</strong>
          {{ accountStatus === 'ATTIVO' ? t('auth.verify.active') : t('auth.verify.pending') }}
        </Message>
      </template>

      <Message v-else-if="state === 'used'" severity="info" :closable="false">{{ t('auth.verify.used') }}</Message>
      <Message v-else-if="state === 'expired'" severity="warn" :closable="false">{{ t('auth.verify.expired') }}</Message>
      <Message v-else-if="state === 'invalid'" severity="error" :closable="false">{{ t('auth.verify.invalid') }}</Message>
      <Message v-else-if="state === 'error'" severity="error" :closable="false">{{ t('auth.errors.generic') }}</Message>
    </div>

    <form v-if="(state === 'expired' || state === 'invalid') && !resent" novalidate @submit.prevent="resend">
      <div class="field">
        <label for="resend-email">{{ t('auth.verify.resendEmail') }}</label>
        <InputText
          id="resend-email"
          v-model="email"
          type="email"
          inputmode="email"
          autocomplete="email"
          required
          fluid
          :invalid="!!emailError"
          :aria-invalid="emailError ? true : undefined"
          :aria-describedby="emailError ? 'resend-email-error' : undefined"
        />
        <small v-if="emailError" id="resend-email-error" class="error">{{ emailError }}</small>
      </div>
      <Button
        type="submit"
        :label="resending ? t('auth.verify.resending') : t('auth.verify.resend')"
        :loading="resending"
        fluid
      />
    </form>
    <Message v-if="resent" severity="success" :closable="false">{{ t('auth.verify.resent') }}</Message>

    <RouterLink v-if="state !== 'loading'" :to="{ name: 'login' }">{{ t('auth.verify.goToLogin') }}</RouterLink>
  </section>
</template>

<style scoped>
.auth-card {
  max-width: 30rem;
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
.loading {
  display: flex;
  align-items: center;
  gap: 0.75rem;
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
.error {
  color: var(--nido-danger-text);
}
</style>
