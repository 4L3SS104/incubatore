<script setup lang="ts">
/** Campi della disponibilità (RF-07): semaforo, "fino al", ore a settimana, per cosa, tipo di contributo. Usato in Onboarding e Modifica profilo. */
import Checkbox from 'primevue/checkbox';
import DatePicker from 'primevue/datepicker';
import InputNumber from 'primevue/inputnumber';
import SelectButton from 'primevue/selectbutton';
import { computed, useId } from 'vue';
import { useI18n } from 'vue-i18n';
import { AVAILABILITY_CHOICES, AVAILABILITY_PURPOSES, CONTRIBUTION_TYPES } from '@/api/profile';
import AvailabilityDot from '@/components/AvailabilityDot.vue';
import type { AvailabilityDraft, UntilMode } from './availability';

const model = defineModel<AvailabilityDraft>({ required: true });
defineProps<{ errors?: Record<string, string> }>();
const { t } = useI18n();
const id = useId();

const statusOptions = AVAILABILITY_CHOICES.map((value) => ({ value, label: t(`availability.${value}`) }));
const untilOptions = (['none', 'week', 'month', 'date'] as UntilMode[]).map((value) => ({
  value,
  label: t(`availabilityForm.untilModes.${value}`),
}));
const tomorrow = computed(() => new Date());

function set<K extends keyof AvailabilityDraft>(key: K, value: AvailabilityDraft[K]) {
  model.value = { ...model.value, [key]: value };
}
function togglePurpose(purpose: AvailabilityDraft['purposes'][number], on: boolean) {
  const others = model.value.purposes.filter((p) => p !== purpose);
  set('purposes', on ? [...others, purpose] : others);
}
function toggleContribution(type: AvailabilityDraft['contributions'][number], on: boolean) {
  const others = model.value.contributions.filter((c) => c !== type);
  set('contributions', on ? [...others, type] : others);
}
</script>

<template>
  <div class="availability-form">
    <div class="field">
      <span :id="`${id}-status`" class="label">{{ t('availabilityForm.status') }}</span>
      <SelectButton
        :model-value="model.availability"
        :options="statusOptions"
        option-label="label"
        option-value="value"
        :allow-empty="false"
        :aria-labelledby="`${id}-status`"
        :invalid="!!errors?.availability"
        @update:model-value="(v) => set('availability', v)"
      >
        <template #option="{ option }">
          <span class="status-option"><AvailabilityDot :value="option.value" /> {{ option.label }}</span>
        </template>
      </SelectButton>
      <small v-if="errors?.availability" class="error" role="alert">{{ t(errors.availability) }}</small>
    </div>

    <div class="field">
      <span :id="`${id}-until`" class="label">{{ t('availabilityForm.until') }}</span>
      <SelectButton
        :model-value="model.untilMode"
        :options="untilOptions"
        option-label="label"
        option-value="value"
        :allow-empty="false"
        :aria-labelledby="`${id}-until`"
        @update:model-value="(v) => set('untilMode', v)"
      />
      <div v-if="model.untilMode === 'date'" class="field">
        <label :for="`${id}-date`">{{ t('availabilityForm.date') }}</label>
        <DatePicker
          :model-value="model.untilDate"
          :input-id="`${id}-date`"
          :min-date="tomorrow"
          date-format="dd/mm/yy"
          show-icon
          :invalid="!!errors?.until"
          :aria-describedby="errors?.until ? `${id}-date-error` : undefined"
          @update:model-value="(v) => set('untilDate', (v as Date | null) ?? null)"
        />
      </div>
      <small v-if="errors?.until" :id="`${id}-date-error`" class="error" role="alert">{{ t(errors.until) }}</small>
      <small v-else-if="model.untilMode !== 'none'" class="hint">{{ t('availabilityForm.expiresHint') }}</small>
    </div>

    <div class="field">
      <label :for="`${id}-hours`">{{ t('availabilityForm.hours') }}</label>
      <InputNumber
        :model-value="model.hoursPerWeek"
        :input-id="`${id}-hours`"
        :min="1"
        :max="40"
        show-buttons
        button-layout="horizontal"
        :invalid="!!errors?.hours"
        class="hours"
        @update:model-value="(v) => set('hoursPerWeek', v ?? null)"
      />
      <small v-if="errors?.hours" class="error" role="alert">{{ t(errors.hours) }}</small>
    </div>

    <fieldset class="field purposes">
      <legend class="label">{{ t('availabilityForm.purposes') }}</legend>
      <div v-for="purpose in AVAILABILITY_PURPOSES" :key="purpose" class="check">
        <Checkbox
          :input-id="`${id}-${purpose}`"
          :model-value="model.purposes.includes(purpose)"
          binary
          @update:model-value="(on) => togglePurpose(purpose, on)"
        />
        <label :for="`${id}-${purpose}`">{{ t(`availabilityPurpose.${purpose}`) }}</label>
      </div>
    </fieldset>

    <fieldset class="field purposes">
      <legend class="label">{{ t('availabilityForm.contributions') }}</legend>
      <div v-for="type in CONTRIBUTION_TYPES" :key="type" class="check">
        <Checkbox
          :input-id="`${id}-${type}`"
          :model-value="model.contributions.includes(type)"
          binary
          @update:model-value="(on) => toggleContribution(type, on)"
        />
        <label :for="`${id}-${type}`">{{ t(`contributionType.${type}`) }}</label>
      </div>
    </fieldset>
  </div>
</template>

<style scoped>
.availability-form {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.label,
label {
  font-weight: 600;
}
.check label {
  font-weight: 400;
}
.status-option {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
}
.hours {
  max-width: 10rem;
}
.purposes {
  border: 0;
  padding: 0;
  margin: 0;
}
.check {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.hint {
  color: var(--p-text-muted-color);
}
.error {
  color: var(--nido-danger-text);
}
</style>
