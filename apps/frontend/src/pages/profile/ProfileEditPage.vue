<script setup lang="ts">
// U8 · Modifica profilo (RF-06, RF-07): sezioni Dati, Competenze, Disponibilità, Account (RF-04), salvate una per una.
// L'admin ha solo Dati e Account [DA CONFERMARE].
import AutoComplete from 'primevue/autocomplete';
import Avatar from 'primevue/avatar';
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Select from 'primevue/select';
import Tag from 'primevue/tag';
import Textarea from 'primevue/textarea';
import { computed, nextTick, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute } from 'vue-router';
import { listSkills, listStudyPaths, type Skill, type StudyPath } from '@/api/catalog';
import {
  getMyProfile,
  type Profile,
  type ProfileLink,
  PROFILE_LIMITS,
  profileErrorKey,
  type ProfileSkill,
  removeAvatar,
  removeMySkill,
  removeProof,
  setMySkill,
  type SkillProof,
  updateAvailability,
  updateProfile,
  uploadAvatar,
} from '@/api/profile';
import type { SkillLevel } from '@/api/projects';
import ChangePasswordForm from '@/components/account/ChangePasswordForm.vue';
import AvailabilityForm from '@/components/profile/AvailabilityForm.vue';
import { availabilityFromProfile, availabilityInput, type AvailabilityDraft, validateAvailability } from '@/components/profile/availability';
import { cleanLinks, linksError } from '@/components/profile/links';
import ProofDialog from '@/components/profile/ProofDialog.vue';
import ProposeSkillDialog from '@/components/ProposeSkillDialog.vue';
import { imageError } from '@/pages/projects/project-form';
import { useAuthStore } from '@/stores/auth';

const { t } = useI18n();
const route = useRoute();
const auth = useAuthStore();

const LEVELS: SkillLevel[] = ['BASE', 'INTERMEDIO', 'AVANZATO'];
const levelOptions = LEVELS.map((value) => ({ value, label: t(`skillLevel.${value}`) }));

const profile = ref<Profile | null>(null);
const paths = ref<StudyPath[]>([]);
const catalog = ref<Skill[]>([]);
const loading = ref(true);
const loadError = ref<string | null>(null);
const isAdmin = computed(() => auth.user?.role === 'ADMIN');

/** Esito per sezione, letto dal lettore di schermo. */
const status = reactive<Record<'data' | 'skills' | 'availability', { ok: boolean; text: string } | null>>({
  data: null,
  skills: null,
  availability: null,
});
const busy = reactive({ data: false, avatar: false, skills: false, availability: false });

// ─── Dati ───
const data = reactive({ firstName: '', lastName: '', bio: '', studyPathId: null as string | null, studyYear: null as number | null, links: [] as ProfileLink[] });
const yearOptions = Array.from({ length: PROFILE_LIMITS.studyYearMax }, (_, i) => ({ value: i + 1, label: t('profile.year', { n: i + 1 }) }));

// ─── Competenze ───
const newSkill = ref<Skill | string | null>(null);
const newLevel = ref<SkillLevel>('BASE');
const suggestions = ref<Skill[]>([]);
const proposeOpen = ref(false);
const proof = reactive<{ open: boolean; skill: ProfileSkill | null; proof: SkillProof | null }>({ open: false, skill: null, proof: null });
const confirm = reactive<{ open: boolean; text: string; run: (() => Promise<Profile>) | null }>({ open: false, text: '', run: null });

// ─── Disponibilità ───
const availability = ref<AvailabilityDraft>({ availability: null, untilMode: 'none', untilDate: null, hoursPerWeek: null, purposes: [], contributions: [] });
const availabilityErrors = ref<Record<string, string>>({});

const initials = computed(() => `${data.firstName[0] ?? ''}${data.lastName[0] ?? ''}`.toUpperCase());

function apply(p: Profile) {
  profile.value = p;
  if (auth.user) {
    auth.user.firstName = p.firstName;
    auth.user.lastName = p.lastName;
    // Profilo nascosto dalla moderazione: la rotta dell'avatar risponde 404, quindi restano le iniziali.
    auth.user.avatarUrl = p.hidden ? null : p.avatarUrl;
  }
}

function fillForms(p: Profile) {
  data.firstName = p.firstName;
  data.lastName = p.lastName;
  data.bio = p.bio ?? '';
  data.studyPathId = p.studyPath?.id ?? null;
  data.studyYear = p.studyYear;
  data.links = p.links.map((l) => ({ ...l }));
  availability.value = availabilityFromProfile(p);
}

onMounted(async () => {
  try {
    const [p, sp, sk] = await Promise.all([getMyProfile(), isAdmin.value ? [] : listStudyPaths(), isAdmin.value ? [] : listSkills()]);
    apply(p);
    fillForms(p);
    // Un percorso disattivato resta visibile finché non lo si cambia.
    paths.value = p.studyPath && !sp.some((x) => x.id === p.studyPath!.id) ? [p.studyPath, ...sp] : sp;
    catalog.value = sk;
  } catch (err) {
    loadError.value = t(profileErrorKey(err));
  } finally {
    loading.value = false;
  }
  if (route.hash) {
    await nextTick();
    document.querySelector(route.hash)?.scrollIntoView();
  }
});

async function run(section: keyof typeof status, action: () => Promise<Profile>, busyKey: keyof typeof busy = section) {
  busy[busyKey] = true;
  status[section] = null;
  try {
    apply(await action());
    status[section] = { ok: true, text: t('profile.editPage.saved') };
    return true;
  } catch (err) {
    status[section] = { ok: false, text: t(profileErrorKey(err)) };
    return false;
  } finally {
    busy[busyKey] = false;
  }
}

async function addLink() {
  data.links.push({ label: '', url: '' });
  await nextTick();
  document.getElementById(`link-label-${data.links.length - 1}`)?.focus();
}

function saveData() {
  if (!data.firstName.trim() || !data.lastName.trim()) {
    status.data = { ok: false, text: t('profile.errors.NAME_REQUIRED') };
    return;
  }
  const problem = linksError(data.links);
  if (problem) {
    status.data = { ok: false, text: t(problem) };
    return;
  }
  void run('data', () =>
    updateProfile({
      firstName: data.firstName,
      lastName: data.lastName,
      bio: data.bio.trim() || null,
      ...(isAdmin.value ? {} : { studyPathId: data.studyPathId, studyYear: data.studyYear }),
      links: cleanLinks(data.links),
    }),
  );
}

function onAvatar(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const problem = imageError(file);
  if (problem) {
    status.data = { ok: false, text: t(problem) };
    return;
  }
  void run('data', () => uploadAvatar(file), 'avatar');
}

// ─── Competenze ───
const mySkillIds = computed(() => new Set(profile.value?.skills.map((s) => s.skillId)));

function search(event: { query: string }) {
  const q = event.query.trim().toLowerCase();
  suggestions.value = catalog.value.filter((s) => !mySkillIds.value.has(s.id) && s.name.toLowerCase().includes(q)).slice(0, 20);
}

async function addSkill() {
  const skill = newSkill.value;
  if (!skill || typeof skill === 'string') return;
  if (await run('skills', () => setMySkill(skill.id, newLevel.value))) {
    newSkill.value = null;
    newLevel.value = 'BASE';
  }
}

function changeLevel(skill: ProfileSkill, level: SkillLevel) {
  void run('skills', () => setMySkill(skill.skillId, level));
}

function askRemoveSkill(skill: ProfileSkill) {
  confirm.text = t('profile.editPage.removeSkillOf', { skill: skill.name });
  confirm.run = () => removeMySkill(skill.skillId);
  confirm.open = true;
}

function askRemoveProof(p: SkillProof) {
  confirm.text = t('profile.editPage.removeProofOf', { title: p.title });
  confirm.run = () => removeProof(p.id);
  confirm.open = true;
}

async function confirmRemove() {
  if (!confirm.run) return;
  const action = confirm.run;
  confirm.open = false;
  await run('skills', action);
}

function openProof(skill: ProfileSkill, p: SkillProof | null) {
  proof.skill = skill;
  proof.proof = p;
  proof.open = true;
}

function onProofSaved(p: Profile) {
  apply(p);
  status.skills = { ok: true, text: t('profile.editPage.saved') };
}

// ─── Disponibilità ───
function saveAvailability() {
  availabilityErrors.value = validateAvailability(availability.value);
  if (Object.keys(availabilityErrors.value).length) return;
  void run('availability', () => updateAvailability(availabilityInput(availability.value)));
}
</script>

<template>
  <section class="edit">
    <h1>{{ t('profile.editPage.title') }}</h1>

    <ProgressSpinner v-if="loading" style="width: 2.5rem; height: 2.5rem" :aria-label="t('profile.loading')" />
    <Message v-else-if="loadError" severity="error" :closable="false">{{ loadError }}</Message>

    <template v-else-if="profile">
      <Message v-if="isAdmin" severity="info" :closable="false">{{ t('profile.editPage.adminOnly') }}</Message>

      <!-- Dati -->
      <section id="dati" class="card" aria-labelledby="dati-title">
        <h2 id="dati-title">{{ t('profile.editPage.sections.data') }}</h2>
        <div class="avatar-row">
          <Avatar
            v-if="profile.avatarUrl"
            :image="profile.avatarUrl"
            shape="circle"
            size="xlarge"
            role="img"
            :aria-label="t('profile.editPage.avatarPreview')"
          />
          <Avatar v-else :label="initials" shape="circle" size="xlarge" aria-hidden="true" />
          <div class="avatar-actions">
            <label class="file-label">
              <input class="sr-only" type="file" accept="image/jpeg,image/png,image/webp" :disabled="busy.avatar" @change="onAvatar">
              <span class="p-button p-button-secondary p-button-sm" :class="{ 'p-disabled': busy.avatar }">
                {{ t('profile.editPage.chooseAvatar') }}
              </span>
            </label>
            <Button
              v-if="profile.avatarUrl"
              :label="t('profile.editPage.removeAvatar')"
              severity="danger"
              text
              size="small"
              :loading="busy.avatar"
              @click="run('data', removeAvatar, 'avatar')"
            />
            <small class="hint">{{ t('profile.editPage.imageHint') }}</small>
          </div>
        </div>

        <form class="form" novalidate @submit.prevent="saveData">
          <div class="row">
            <div class="field">
              <label for="first-name">{{ t('profile.editPage.firstName') }}</label>
              <InputText id="first-name" v-model="data.firstName" autocomplete="given-name" :maxlength="PROFILE_LIMITS.nameMax" />
            </div>
            <div class="field">
              <label for="last-name">{{ t('profile.editPage.lastName') }}</label>
              <InputText id="last-name" v-model="data.lastName" autocomplete="family-name" :maxlength="PROFILE_LIMITS.nameMax" />
            </div>
          </div>
          <div class="field">
            <label for="bio">{{ t('profile.editPage.bio') }}</label>
            <Textarea id="bio" v-model="data.bio" rows="3" auto-resize :maxlength="PROFILE_LIMITS.bioMax" aria-describedby="bio-hint" />
            <small id="bio-hint" class="hint">{{ t('profile.editPage.bioHint') }} {{ data.bio.length }}/{{ PROFILE_LIMITS.bioMax }}</small>
          </div>
          <div v-if="!isAdmin" class="field">
            <label for="study-path">{{ t('profile.editPage.studyPath') }}</label>
            <Select
              v-model="data.studyPathId"
              input-id="study-path"
              :options="paths"
              option-label="name"
              option-value="id"
              show-clear
              :placeholder="t('profile.editPage.noStudyPath')"
            />
          </div>
          <div v-if="!isAdmin" class="field">
            <label for="study-year">{{ t('profile.editPage.studyYear') }}</label>
            <Select
              v-model="data.studyYear"
              input-id="study-year"
              :options="yearOptions"
              option-label="label"
              option-value="value"
              show-clear
              :placeholder="t('profile.editPage.noStudyYear')"
            />
          </div>
          <fieldset class="links">
            <legend>{{ t('profile.editPage.links') }}</legend>
            <small class="hint">{{ t('profile.editPage.linksHint', { max: PROFILE_LIMITS.links }) }}</small>
            <div v-for="(link, i) in data.links" :key="i" class="link-row">
              <div class="field">
                <label :for="`link-label-${i}`">{{ t('profile.editPage.linkLabel', { n: i + 1 }) }}</label>
                <InputText :id="`link-label-${i}`" v-model="link.label" :maxlength="PROFILE_LIMITS.linkLabelMax" />
              </div>
              <div class="field grow">
                <label :for="`link-url-${i}`">{{ t('profile.editPage.linkUrl', { n: i + 1 }) }}</label>
                <InputText :id="`link-url-${i}`" v-model="link.url" type="url" :maxlength="PROFILE_LIMITS.urlMax" />
              </div>
              <Button
                :label="t('profile.editPage.removeLink')"
                :aria-label="t('profile.editPage.removeLinkOf', { n: i + 1 })"
                severity="danger"
                text
                size="small"
                @click="data.links.splice(i, 1)"
              />
            </div>
            <Button
              v-if="data.links.length < PROFILE_LIMITS.links"
              :label="t('profile.editPage.addLink')"
              severity="secondary"
              outlined
              size="small"
              class="self-start"
              @click="addLink"
            />
          </fieldset>
          <div class="save">
            <span aria-live="polite">
              <small v-if="status.data" :class="status.data.ok ? 'ok' : 'error'">{{ status.data.text }}</small>
            </span>
            <Button type="submit" :label="t('profile.editPage.saveData')" :loading="busy.data" />
          </div>
        </form>
      </section>

      <!-- Competenze -->
      <section v-if="!isAdmin" id="competenze" class="card" aria-labelledby="competenze-title">
        <h2 id="competenze-title">{{ t('profile.editPage.sections.skills') }}</h2>

        <form class="add-skill" novalidate @submit.prevent="addSkill">
          <div class="field grow">
            <label for="new-skill">{{ t('profile.editPage.addSkill') }}</label>
            <AutoComplete
              v-model="newSkill"
              input-id="new-skill"
              :suggestions="suggestions"
              option-label="name"
              :placeholder="t('profile.editPage.addSkillPlaceholder')"
              force-selection
              dropdown
              @complete="search"
            >
              <template #option="{ option }">{{ option.name }} <span class="hint">· {{ option.area.name }}</span></template>
            </AutoComplete>
          </div>
          <div class="field">
            <label for="new-level">{{ t('profile.editPage.level') }}</label>
            <Select v-model="newLevel" input-id="new-level" :options="levelOptions" option-label="label" option-value="value" />
          </div>
          <Button type="submit" :label="t('profile.editPage.addSkill')" :disabled="!newSkill || typeof newSkill === 'string'" :loading="busy.skills" />
        </form>
        <Button :label="t('profile.editPage.proposeLink')" link class="propose" @click="proposeOpen = true" />

        <p v-if="profile.skills.length === 0" class="hint">{{ t('profile.noSkills') }}</p>
        <ul class="skills">
          <li v-for="skill in profile.skills" :key="skill.skillId" class="skill">
            <div class="skill-head">
              <span class="skill-name">{{ skill.name }} <span class="hint">· {{ skill.area.name }}</span></span>
              <Tag v-if="skill.proven" :value="t('profile.proven')" severity="success" />
              <span class="spacer" />
              <Select
                :model-value="skill.level"
                :options="levelOptions"
                option-label="label"
                option-value="value"
                :aria-label="t('profile.editPage.levelOf', { skill: skill.name })"
                size="small"
                @update:model-value="(v) => changeLevel(skill, v)"
              />
              <Button
                :label="t('profile.editPage.removeSkill')"
                severity="danger"
                text
                size="small"
                :aria-label="t('profile.editPage.removeSkillOf', { skill: skill.name })"
                @click="askRemoveSkill(skill)"
              />
            </div>
            <div class="proofs">
              <span class="hint">{{ t('profile.editPage.proofs', { n: skill.proofs.length }) }}</span>
              <ul>
                <li v-for="p in skill.proofs" :key="p.id" class="proof">
                  <span>{{ p.title }}</span>
                  <Tag v-if="p.hidden" :value="t('profile.hiddenProof')" severity="warn" />
                  <Button :label="t('profile.editPage.editProof')" text size="small" :aria-label="t('profile.editPage.editProofOf', { title: p.title })" @click="openProof(skill, p)" />
                  <Button
                    :label="t('profile.editPage.removeProof')"
                    severity="danger"
                    text
                    size="small"
                    :aria-label="t('profile.editPage.removeProofOf', { title: p.title })"
                    @click="askRemoveProof(p)"
                  />
                </li>
              </ul>
              <Button
                v-if="skill.proofs.length < PROFILE_LIMITS.proofsPerSkill"
                :label="t('profile.editPage.addProof')"
                :aria-label="t('profile.editPage.addProofTo', { skill: skill.name })"
                severity="secondary"
                size="small"
                outlined
                @click="openProof(skill, null)"
              />
            </div>
          </li>
        </ul>
        <p aria-live="polite" class="status">
          <small v-if="status.skills" :class="status.skills.ok ? 'ok' : 'error'">{{ status.skills.text }}</small>
        </p>
      </section>

      <!-- Disponibilità -->
      <section v-if="!isAdmin" id="disponibilita" class="card" aria-labelledby="disponibilita-title">
        <h2 id="disponibilita-title">{{ t('profile.editPage.sections.availability') }}</h2>
        <form class="form" novalidate @submit.prevent="saveAvailability">
          <AvailabilityForm v-model="availability" :errors="availabilityErrors" />
          <div class="save">
            <span aria-live="polite">
              <small v-if="status.availability" :class="status.availability.ok ? 'ok' : 'error'">{{ status.availability.text }}</small>
            </span>
            <Button type="submit" :label="t('profile.editPage.saveAvailability')" :loading="busy.availability" />
          </div>
        </form>
      </section>

      <!-- Account (RF-04) -->
      <section id="account" class="card" aria-labelledby="account-title">
        <h2 id="account-title">{{ t('profile.editPage.sections.account') }}</h2>
        <ChangePasswordForm />
        <template v-if="!isAdmin">
          <p class="hint">{{ t('profile.editPage.redoOnboardingHint') }}</p>
          <RouterLink v-slot="{ navigate, href }" :to="{ name: 'onboarding' }" custom>
            <Button as="a" :href="href" :label="t('profile.editPage.redoOnboarding')" severity="secondary" outlined class="self-start" @click="navigate" />
          </RouterLink>
        </template>
      </section>

      <RouterLink :to="{ name: 'privacy' }">{{ t('privacy.title') }}</RouterLink>

      <ProofDialog
        v-if="proof.skill"
        v-model:visible="proof.open"
        :skill-id="proof.skill.skillId"
        :skill-name="proof.skill.name"
        :proof="proof.proof"
        @saved="onProofSaved"
      />
      <ProposeSkillDialog v-model:visible="proposeOpen" :initial-name="typeof newSkill === 'string' ? newSkill : ''" />
      <Dialog v-model:visible="confirm.open" modal :header="confirm.text" :style="{ width: 'min(26rem, 95vw)' }">
        <div class="actions">
          <Button :label="t('profile.proofDialog.cancel')" severity="secondary" text @click="confirm.open = false" />
          <Button :label="t('profile.editPage.removeSkill')" severity="danger" autofocus @click="confirmRemove" />
        </div>
      </Dialog>
    </template>
  </section>
</template>

<style scoped>
.edit {
  max-width: 46rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
h1 {
  margin: 0;
}
.card {
  border: 1px solid var(--p-content-border-color);
  border-radius: 1rem;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  scroll-margin-top: 5rem;
}
.card h2 {
  margin: 0;
  font-size: var(--nido-fs-lg);
}
.form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  gap: 1rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.field label {
  font-weight: 600;
}
.links {
  border: 0;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}
.links legend {
  padding: 0;
  font-weight: 600;
}
.link-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem;
}
.grow {
  flex: 1;
  min-width: 12rem;
}
.avatar-row {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.avatar-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
}
.file-label span {
  cursor: pointer;
  display: inline-flex;
  gap: 0.4rem;
  align-items: center;
}
.file-label:focus-within span {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
.save {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.75rem;
}
.add-skill {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.75rem;
}
.propose {
  align-self: flex-start;
  padding-left: 0;
}
.skills {
  list-style: none;
  margin: 0;
  padding: 0;
}
.skill {
  border-top: 1px solid var(--p-content-border-color);
  padding: 0.75rem 0;
}
.skill-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
.skill-name {
  font-weight: 600;
}
.spacer {
  flex: 1;
}
.proofs {
  margin: 0.5rem 0 0 0.75rem;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
}
.proofs ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.proof {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.25rem;
}
.status {
  margin: 0;
}
.self-start {
  align-self: flex-start;
  text-decoration: none;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
.hint {
  color: var(--p-text-muted-color);
  font-weight: 400;
}
.ok {
  color: var(--nido-success-text);
}
.error {
  color: var(--nido-danger-text);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
