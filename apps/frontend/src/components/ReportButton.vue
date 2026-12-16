<script setup lang="ts">
/**
 * RF-16: bottone "Segnala" con la sua finestra (motivo dalla lista + dettagli facoltativi).
 * Lo stesso per progetto, profilo e prova. Chi lo mostra decide se si può segnalare (mai l'admin, mai il proprio).
 */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import RadioButton from 'primevue/radiobutton';
import Textarea from 'primevue/textarea';
import { ref, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { DETAILS_MAX, REPORT_REASONS, createReport, reportErrorKey, type ReportReason, type ReportTarget } from '@/api/reports';

const props = withDefaults(
  defineProps<{ targetType: ReportTarget; targetId: string; label?: string; size?: 'small' }>(),
  { label: undefined, size: undefined },
);
const { t } = useI18n();
const id = useId();

const open = ref(false);
const reason = ref<ReportReason | null>(null);
const details = ref('');
const missing = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);
const sent = ref(false);

function show() {
  reason.value = null;
  details.value = '';
  missing.value = false;
  error.value = null;
  open.value = true;
}

async function send() {
  if (!reason.value) {
    missing.value = true;
    return;
  }
  busy.value = true;
  error.value = null;
  try {
    await createReport({ targetType: props.targetType, targetId: props.targetId, reason: reason.value, details: details.value });
    sent.value = true;
    open.value = false;
  } catch (err) {
    error.value = t(reportErrorKey(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <span class="report">
    <Button
      v-if="!sent"
      :label="label ?? t('reports.button')"
      severity="secondary"
      text
      :size="size"
      :aria-label="`${label ?? t('reports.button')}: ${t(`reports.targets.${targetType}`)}`"
      @click="show"
    />
    <span v-else class="sent" role="status">{{ t('reports.sent') }}</span>

    <Dialog v-model:visible="open" modal :header="t('reports.title', { target: t(`reports.targets.${targetType}`) })" :style="{ width: 'min(30rem, 95vw)' }">
      <form class="form" novalidate @submit.prevent="send">
        <p class="intro">{{ t('reports.intro') }}</p>
        <fieldset class="reasons" :aria-describedby="missing ? `${id}-missing` : undefined">
          <legend>{{ t('reports.reasonLabel') }}</legend>
          <div v-for="r in REPORT_REASONS" :key="r" class="reason">
            <RadioButton v-model="reason" :input-id="`${id}-${r}`" :value="r" :name="`${id}-reason`" @update:model-value="missing = false" />
            <label :for="`${id}-${r}`">{{ t(`reports.reasons.${r}`) }}</label>
          </div>
          <small v-if="missing" :id="`${id}-missing`" class="error">{{ t('reports.reasonRequired') }}</small>
        </fieldset>
        <div class="field">
          <label :for="`${id}-details`">{{ t('reports.detailsLabel') }}</label>
          <Textarea :id="`${id}-details`" v-model="details" rows="3" auto-resize :maxlength="DETAILS_MAX" />
          <small class="count">{{ details.length }}/{{ DETAILS_MAX }}</small>
        </div>
        <div aria-live="polite">
          <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
        </div>
        <div class="actions">
          <Button :label="t('reasonDialog.cancel')" severity="secondary" text @click="open = false" />
          <Button type="submit" :label="t('reports.send')" :loading="busy" />
        </div>
      </form>
    </Dialog>
  </span>
</template>

<style scoped>
.report {
  display: inline-flex;
}
.sent {
  align-self: center;
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-sm);
}
.form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.intro {
  margin: 0;
  color: var(--nido-text-muted);
}
.reasons {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  border: 0;
}
legend,
.field label {
  margin-bottom: 0.35rem;
  font-weight: 600;
}
.reason {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.count {
  align-self: flex-end;
  color: var(--nido-text-muted);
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
