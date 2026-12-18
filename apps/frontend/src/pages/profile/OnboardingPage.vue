<script setup lang="ts">
// U5 · Onboarding (RF-06): percorso → aree → competenze suggerite con livello; disponibilità facoltativa in fondo.
// Si può saltare: "Salta" non si ripropone ai login successivi. Si rifà da Modifica profilo.
import Button from 'primevue/button';
import Checkbox from 'primevue/checkbox';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import RadioButton from 'primevue/radiobutton';
import SelectButton from 'primevue/selectbutton';
import Step from 'primevue/step';
import StepList from 'primevue/steplist';
import Stepper from 'primevue/stepper';
import ToggleSwitch from 'primevue/toggleswitch';
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { listSkillAreas, listSkills, listStudyPaths, type Skill, type SkillArea, type StudyPath } from '@/api/catalog';
import { completeOnboarding, getMyProfile, skipOnboarding } from '@/api/profile';
import type { SkillLevel } from '@/api/projects';
import AvailabilityForm from '@/components/profile/AvailabilityForm.vue';
import { availabilityFromProfile, availabilityInput, type AvailabilityDraft, validateAvailability } from '@/components/profile/availability';
import ProposeSkillDialog from '@/components/ProposeSkillDialog.vue';
import { useAuthStore } from '@/stores/auth';

const { t } = useI18n();
const router = useRouter();
const auth = useAuthStore();

const LEVELS: SkillLevel[] = ['BASE', 'INTERMEDIO', 'AVANZATO'];
const levelOptions = [
  { value: null, label: t('onboarding.notChosen') },
  ...LEVELS.map((value) => ({ value, label: t(`skillLevel.${value}`) })),
];

const step = ref('1');
const loading = ref(true);
const loadFailed = ref(false);
const busy = ref(false);
const error = ref<string | null>(null);

const paths = ref<StudyPath[]>([]);
const areas = ref<SkillArea[]>([]);
const skills = ref<Skill[]>([]);

const studyPathId = ref<string | null>(null);
const areaIds = ref<string[]>([]);
const levels = reactive<Record<string, SkillLevel | null>>({});
const withAvailability = ref(false);
const availability = ref<AvailabilityDraft>(availabilityFromProfile({ availability: 'DA_AGGIORNARE', availableUntil: null, hoursPerWeek: null, availabilityPurposes: [], contributionTypes: [] }));
const availabilityErrors = ref<Record<string, string>>({});
const proposeOpen = ref(false);

onMounted(async () => {
  try {
    const [p, a, s, me] = await Promise.all([listStudyPaths(), listSkillAreas(), listSkills(), getMyProfile()]);
    paths.value = p;
    areas.value = a;
    skills.value = s;
    // Se l'onboarding si rifà, si parte da quello che c'è già nel profilo.
    studyPathId.value = me.studyPath && p.some((x) => x.id === me.studyPath!.id) ? me.studyPath.id : null;
    for (const mine of me.skills) levels[mine.skillId] = mine.level;
    areaIds.value = [...new Set(me.skills.map((x) => x.area.id))].filter((id) => a.some((x) => x.id === id));
    availability.value = availabilityFromProfile(me);
  } catch {
    loadFailed.value = true;
  } finally {
    loading.value = false;
  }
});

const suggested = computed(() =>
  areas.value
    .filter((a) => areaIds.value.includes(a.id))
    .map((area) => ({ area, skills: skills.value.filter((s) => s.area.id === area.id) }))
    .filter((group) => group.skills.length > 0),
);

function toggleArea(id: string, on: boolean) {
  areaIds.value = on ? [...areaIds.value, id] : areaIds.value.filter((x) => x !== id);
}

async function goTo(next: string) {
  step.value = next;
  await nextTick();
  document.getElementById(`step-${next}-title`)?.focus();
}

function done() {
  if (auth.user) auth.user.onboardingDoneAt = new Date().toISOString();
  void router.push({ name: 'home' });
}

async function skip() {
  busy.value = true;
  error.value = null;
  try {
    await skipOnboarding();
    done();
  } catch {
    error.value = t('onboarding.errors.generic');
  } finally {
    busy.value = false;
  }
}

async function finish() {
  availabilityErrors.value = withAvailability.value ? validateAvailability(availability.value) : {};
  if (Object.keys(availabilityErrors.value).length) return;
  busy.value = true;
  error.value = null;
  try {
    // Solo le competenze delle aree scelte: quelle tolte dalla selezione non si salvano.
    const visible = new Set(suggested.value.flatMap((g) => g.skills.map((s) => s.id)));
    await completeOnboarding({
      studyPathId: studyPathId.value,
      skills: Object.entries(levels)
        .filter(([id, level]) => level && visible.has(id))
        .map(([skillId, level]) => ({ skillId, level: level! })),
      ...(withAvailability.value ? { availability: availabilityInput(availability.value) } : {}),
    });
    done();
  } catch {
    error.value = t('onboarding.errors.generic');
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="onboarding">
    <h1>{{ t('onboarding.title') }}</h1>
    <p class="intro">{{ t('onboarding.intro') }}</p>

    <ProgressSpinner v-if="loading" style="width: 2.5rem; height: 2.5rem" :aria-label="t('profile.loading')" />
    <Message v-else-if="loadFailed" severity="error" :closable="false">{{ t('profile.errors.generic') }}</Message>

    <template v-else>
      <Stepper :value="step" linear>
        <StepList>
          <Step value="1">{{ t('onboarding.steps.path') }}</Step>
          <Step value="2">{{ t('onboarding.steps.areas') }}</Step>
          <Step value="3">{{ t('onboarding.steps.skills') }}</Step>
        </StepList>
      </Stepper>

      <form class="panel" novalidate @submit.prevent="step === '3' ? finish() : goTo(String(Number(step) + 1))">
        <fieldset v-if="step === '1'" class="choices">
          <legend id="step-1-title" tabindex="-1" class="question">{{ t('onboarding.pathQuestion') }}</legend>
          <div v-for="path in paths" :key="path.id" class="choice">
            <RadioButton v-model="studyPathId" :input-id="`path-${path.id}`" name="studyPath" :value="path.id" />
            <label :for="`path-${path.id}`">{{ path.name }}</label>
          </div>
        </fieldset>

        <fieldset v-else-if="step === '2'" class="choices">
          <legend id="step-2-title" tabindex="-1" class="question">{{ t('onboarding.areasQuestion') }}</legend>
          <p class="hint">{{ t('onboarding.areasHint') }}</p>
          <div v-for="area in areas" :key="area.id" class="choice">
            <Checkbox
              :input-id="`area-${area.id}`"
              :model-value="areaIds.includes(area.id)"
              binary
              @update:model-value="(on) => toggleArea(area.id, on)"
            />
            <label :for="`area-${area.id}`">{{ area.name }}</label>
          </div>
        </fieldset>

        <div v-else class="skills-step">
          <h2 id="step-3-title" tabindex="-1" class="question">{{ t('onboarding.skillsQuestion') }}</h2>
          <p class="hint">{{ t('onboarding.skillsHint') }}</p>
          <p v-if="suggested.length === 0">{{ t('onboarding.noAreas') }}</p>
          <div v-for="group in suggested" :key="group.area.id" class="group">
            <h3>{{ group.area.name }}</h3>
            <div v-for="skill in group.skills" :key="skill.id" class="skill-row">
              <span :id="`skill-${skill.id}`" class="skill-name">{{ skill.name }}</span>
              <SelectButton
                :model-value="levels[skill.id] ?? null"
                :options="levelOptions"
                option-label="label"
                option-value="value"
                :allow-empty="false"
                :aria-label="t('onboarding.levelFor', { skill: skill.name })"
                size="small"
                @update:model-value="(v) => (levels[skill.id] = v)"
              />
            </div>
          </div>
          <Button :label="t('profile.editPage.proposeLink')" link class="propose" @click="proposeOpen = true" />

          <div class="availability-toggle">
            <ToggleSwitch v-model="withAvailability" input-id="with-availability" />
            <label for="with-availability">{{ t('onboarding.availabilityToggle') }}</label>
          </div>
          <AvailabilityForm v-if="withAvailability" v-model="availability" :errors="availabilityErrors" />
        </div>

        <div aria-live="polite">
          <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
        </div>

        <div class="actions">
          <Button :label="t('onboarding.skip')" severity="secondary" text :disabled="busy" @click="skip" />
          <span class="spacer" />
          <Button v-if="step !== '1'" :label="t('onboarding.back')" severity="secondary" :disabled="busy" @click="goTo(String(Number(step) - 1))" />
          <Button type="submit" :label="step === '3' ? t('onboarding.finish') : t('onboarding.next')" :loading="busy" />
        </div>
      </form>
    </template>

    <ProposeSkillDialog v-model:visible="proposeOpen" />
  </section>
</template>

<style scoped>
.onboarding {
  max-width: 42rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
}
.intro,
.hint {
  color: var(--p-text-muted-color);
}
.panel {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  margin-top: 1.5rem;
}
.choices {
  border: 0;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.question {
  font-size: var(--nido-fs-lg);
  font-weight: 700;
  margin: 0 0 0.5rem;
  padding: 0;
}
.choice {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.75rem;
}
.choice label {
  flex: 1;
  cursor: pointer;
}
.group h3 {
  font-size: var(--nido-fs-md);
  margin: 1rem 0 0.5rem;
}
.skill-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}
.skill-name {
  font-weight: 600;
}
.propose {
  align-self: flex-start;
  padding-left: 0;
}
.skills-step {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}
.availability-toggle {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 1.25rem 0 0.5rem;
}
@media (max-width: 30rem) {
  :deep(.p-stepper-separator) {
    display: none;
  }
}
.actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
.spacer {
  flex: 1;
}
</style>
