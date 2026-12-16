<script setup lang="ts">
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import { nextTick, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { forgotPassword } from '@/api/auth';
import { ApiError } from '@/api/client';
import { type FieldErrors, validateEmail } from './password-forms';

const { t, te } = useI18n();

const email = ref('');
const errors = ref<FieldErrors<'email'>>({});
const formError = ref<string | null>(null);
const submitting = ref(false);
const sent = ref(false);
const sentHeading = ref<HTMLElement | null>(null);

async function submit() {
  formError.value = null;
  errors.value = validateEmail(email.value);
  if (errors.value.email) {
    document.getElementById('email')?.focus();
    return;
  }

  submitting.value = true;
  try {
    await forgotPassword(email.value.trim());
    // Messaggio sempre uguale: non si scopre se l'email esiste (RF-04).
    sent.value = true;
    await nextTick();
    sentHeading.value?.focus();
  } catch (err) {
    const key = err instanceof ApiError ? `auth.errors.${err.code}` : '';
    formError.value = key && te(key) ? t(key) : t('auth.errors.generic');
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <section class="auth-card">
    <h1 ref="sentHeading" tabindex="-1">{{ t('auth.forgot.title') }}</h1>

    <template v-if="sent">
      <Message severity="success" :closable="false">{{ t('auth.forgot.sent') }}</Message>
      <p class="hint">{{ t('auth.forgot.sentHint') }}</p>
    </template>

    <template v-else>
      <p class="intro">{{ t('auth.forgot.intro') }}</p>
      <form novalidate @submit.prevent="submit">
        <div class="field">
          <label for="email">{{ t('auth.email') }}</label>
          <InputText
            id="email"
            v-model="email"
            type="email"
            inputmode="email"
            autocomplete="email"
            required
            fluid
            :invalid="!!errors.email"
            :aria-invalid="errors.email ? true : undefined"
            :aria-describedby="errors.email ? 'email-error' : undefined"
          />
          <small v-if="errors.email" id="email-error" class="error">{{ t(errors.email) }}</small>
        </div>

        <div aria-live="polite">
          <Message v-if="formError" severity="error" :closable="false">{{ formError }}</Message>
        </div>

        <Button
          type="submit"
          :label="submitting ? t('auth.forgot.submitting') : t('auth.forgot.submit')"
          :loading="submitting"
          fluid
        />
      </form>
    </template>

    <p class="switch">
      <RouterLink :to="{ name: 'login' }">{{ t('auth.forgot.backToLogin') }}</RouterLink>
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
.error {
  color: var(--nido-danger-text);
}
.switch {
  margin: 0;
  text-align: center;
}
</style>
