<script setup lang="ts">
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import Password from 'primevue/password';
import Select from 'primevue/select';
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { register } from '@/api/auth';
import { listStudyPaths, type StudyPath } from '@/api/catalog';
import { ApiError } from '@/api/client';
import { type RegisterErrors, type RegisterField, type RegisterForm, validateRegister } from './register-form';

const { t, te } = useI18n();

const form = reactive<RegisterForm>({
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  confirmPassword: '',
  studyPathId: null,
  acceptPrivacy: false,
});
const errors = ref<RegisterErrors>({});
const formError = ref<string | null>(null);
const submitting = ref(false);
const registeredEmail = ref<string | null>(null);
const successHeading = ref<HTMLElement | null>(null);

const studyPaths = ref<StudyPath[]>([]);
const studyPathsLoading = ref(true);
const studyPathsFailed = ref(false);

onMounted(async () => {
  try {
    studyPaths.value = await listStudyPaths();
  } catch {
    studyPathsFailed.value = true;
  } finally {
    studyPathsLoading.value = false;
  }
});

const fieldOrder: RegisterField[] = ['firstName', 'lastName', 'email', 'password', 'confirmPassword', 'acceptPrivacy'];
const firstInvalid = computed(() => fieldOrder.find((f) => errors.value[f]));

/** Attributi ARIA di un campo: stato di errore e collegamento al messaggio. */
function aria(field: RegisterField, hintId?: string) {
  const describedBy = [hintId, errors.value[field] ? `${field}-error` : undefined].filter(Boolean).join(' ');
  return {
    'aria-invalid': errors.value[field] ? (true as const) : undefined,
    'aria-describedby': describedBy || undefined,
  };
}

async function submit() {
  formError.value = null;
  errors.value = validateRegister(form);
  if (firstInvalid.value) {
    document.getElementById(firstInvalid.value)?.focus();
    return;
  }

  submitting.value = true;
  try {
    const res = await register({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim(),
      password: form.password,
      studyPathId: form.studyPathId ?? undefined,
      acceptPrivacy: form.acceptPrivacy,
    });
    registeredEmail.value = res.email;
    await nextTick();
    successHeading.value?.focus();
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
  if (err.code === 'EMAIL_DOMAIN_NOT_ALLOWED' || err.code === 'EMAIL_ALREADY_REGISTERED') {
    errors.value = { email: key };
    document.getElementById('email')?.focus();
  } else if (err.code && te(key)) {
    formError.value = t(key);
  } else {
    formError.value = t(err.status === 400 ? 'auth.errors.invalidData' : 'auth.errors.generic');
  }
}
</script>

<template>
  <section class="auth-card">
    <template v-if="registeredEmail">
      <h1 ref="successHeading" tabindex="-1">{{ t('auth.register.successTitle') }}</h1>
      <Message severity="success" :closable="false">
        {{ t('auth.register.successText', { email: registeredEmail }) }}
      </Message>
      <p class="hint">{{ t('auth.register.successHint') }}</p>
      <RouterLink :to="{ name: 'login' }">{{ t('auth.verify.goToLogin') }}</RouterLink>
    </template>

    <template v-else>
      <h1>{{ t('auth.register.title') }}</h1>
      <p class="intro">{{ t('auth.register.intro') }}</p>

      <form novalidate @submit.prevent="submit">
        <div class="row">
          <div class="field">
            <label for="firstName">{{ t('auth.register.firstName') }}</label>
            <InputText
              id="firstName"
              v-model="form.firstName"
              autocomplete="given-name"
              required
              fluid
              :invalid="!!errors.firstName"
              v-bind="aria('firstName')"
            />
            <small v-if="errors.firstName" id="firstName-error" class="error">{{ t(errors.firstName) }}</small>
          </div>
          <div class="field">
            <label for="lastName">{{ t('auth.register.lastName') }}</label>
            <InputText
              id="lastName"
              v-model="form.lastName"
              autocomplete="family-name"
              required
              fluid
              :invalid="!!errors.lastName"
              v-bind="aria('lastName')"
            />
            <small v-if="errors.lastName" id="lastName-error" class="error">{{ t(errors.lastName) }}</small>
          </div>
        </div>

        <div class="field">
          <label for="email">{{ t('auth.register.email') }}</label>
          <InputText
            id="email"
            v-model="form.email"
            type="email"
            inputmode="email"
            autocomplete="email"
            required
            fluid
            :invalid="!!errors.email"
            v-bind="aria('email', 'email-hint')"
          />
          <small id="email-hint" class="hint">{{ t('auth.register.emailHint') }}</small>
          <small v-if="errors.email" id="email-error" class="error">{{ t(errors.email) }}</small>
        </div>

        <div class="field">
          <label for="password">{{ t('auth.register.password') }}</label>
          <Password
            v-model="form.password"
            input-id="password"
            :input-props="{ autocomplete: 'new-password', required: true, ...aria('password', 'password-hint') }"
            :prompt-label="t('auth.register.strength.prompt')"
            :weak-label="t('auth.register.strength.weak')"
            :medium-label="t('auth.register.strength.medium')"
            :strong-label="t('auth.register.strength.strong')"
            :invalid="!!errors.password"
            fluid
          />
          <small id="password-hint" class="hint">{{ t('auth.register.passwordHint') }}</small>
          <small v-if="errors.password" id="password-error" class="error">{{ t(errors.password) }}</small>
        </div>

        <div class="field">
          <label for="confirmPassword">{{ t('auth.register.confirmPassword') }}</label>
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

        <div class="field">
          <label id="studyPath-label" for="studyPath">{{ t('auth.register.studyPath') }}</label>
          <Select
            v-model="form.studyPathId"
            input-id="studyPath"
            label-id="studyPath-label"
            :options="studyPaths"
            option-label="name"
            option-value="id"
            :placeholder="t('auth.register.studyPathPlaceholder')"
            :loading="studyPathsLoading"
            :disabled="studyPathsFailed"
            show-clear
            fluid
          />
          <small v-if="studyPathsFailed" class="hint">{{ t('auth.register.studyPathsUnavailable') }}</small>
        </div>

        <div class="field">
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
          <!-- In un'altra scheda: i dati già scritti nel form non si perdono. -->
          <RouterLink :to="{ name: 'privacy' }" target="_blank" class="privacy-link">
            {{ t('auth.register.readPrivacy') }}
          </RouterLink>
          <small v-if="errors.acceptPrivacy" id="acceptPrivacy-error" class="error">{{ t(errors.acceptPrivacy) }}</small>
        </div>

        <Message v-if="formError" severity="error" :closable="false">{{ formError }}</Message>

        <Button
          type="submit"
          :label="submitting ? t('auth.register.submitting') : t('auth.register.submit')"
          :loading="submitting"
          fluid
        />
      </form>

      <p class="switch">
        {{ t('auth.register.haveAccount') }}
        <RouterLink :to="{ name: 'login' }">{{ t('auth.register.goToLogin') }}</RouterLink>
      </p>
    </template>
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
h1:focus {
  outline: none;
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
.row {
  display: grid;
  gap: 1rem;
}
@media (min-width: 30rem) {
  .row {
    grid-template-columns: 1fr 1fr;
  }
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
.privacy-link {
  align-self: flex-start;
}
.hint {
  color: var(--p-text-muted-color);
}
.error {
  color: var(--nido-danger-text);
}
.switch {
  margin: 0;
  text-align: center;
}
</style>
