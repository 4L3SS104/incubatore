<script setup lang="ts">
// U4 · Nuovo progetto / Modifica progetto (RF-08, RF-09): un solo form con copertina, testi e ruoli.
import AutoComplete from 'primevue/autocomplete';
import Button from 'primevue/button';
import Fieldset from 'primevue/fieldset';
import InputNumber from 'primevue/inputnumber';
import InputText from 'primevue/inputtext';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Select from 'primevue/select';
import Textarea from 'primevue/textarea';
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { listSkills, type Skill } from '@/api/catalog';
import {
  addRole,
  createProject,
  getProject,
  PROJECT_LIMITS,
  projectErrorKey,
  type ProjectDetail,
  removeProjectImage,
  SKILL_LEVELS,
  updateProject,
  updateRole,
  uploadProjectImage,
} from '@/api/projects';
import {
  createInput,
  draftFromProject,
  emptyDraft,
  emptyRole,
  imageError,
  planEdit,
  type ProjectDraft,
  type RoleDraft,
  validateDraft,
} from './project-form';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();

const projectId = computed(() => (route.name === 'project-edit' ? String(route.params.id) : null));
const editing = computed(() => projectId.value !== null);

const draft = reactive<ProjectDraft>(emptyDraft());
const original = ref<ProjectDetail | null>(null);
const errors = ref<Record<string, string>>({});
const formError = ref<string | null>(null);
const loading = ref(false);
const saving = ref(false);

// ─── Copertina ───
const imageFile = ref<File | null>(null);
const imagePreview = ref<string | null>(null);
const removeImage = ref(false);
const imageMessage = ref<string | null>(
  route.query.immagine === 'non-caricata' ? t('projects.form.imageNotUploaded') : null,
);

function setPreview(url: string | null) {
  if (imagePreview.value?.startsWith('blob:')) URL.revokeObjectURL(imagePreview.value);
  imagePreview.value = url;
}

function onImageChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  const problem = imageError(file);
  if (problem) {
    imageMessage.value = t(problem);
    return;
  }
  imageMessage.value = null;
  imageFile.value = file;
  removeImage.value = false;
  setPreview(URL.createObjectURL(file));
}

function clearImage() {
  imageFile.value = null;
  removeImage.value = Boolean(original.value?.imageUrl);
  setPreview(null);
}

onBeforeUnmount(() => setPreview(null));

// ─── Competenze ───
const catalog = ref<Skill[]>([]);
const suggestions = ref<Skill[]>([]);
const skillQuery = reactive<Record<string, Skill | string | null>>({});
const levelOptions = SKILL_LEVELS.map((value) => ({ value, label: t(`skillLevel.${value}`) }));

function searchSkills(role: RoleDraft, query: string) {
  const q = query.trim().toLowerCase();
  const chosen = new Set(role.skills.map((s) => s.skillId));
  suggestions.value = catalog.value.filter((s) => !chosen.has(s.id) && s.name.toLowerCase().includes(q)).slice(0, 20);
}

function addSkill(role: RoleDraft, skill: Skill) {
  if (!role.skills.some((s) => s.skillId === skill.id)) {
    role.skills.push({ skillId: skill.id, name: skill.name, minLevel: null });
  }
  skillQuery[role.key] = null;
}

// ─── Ruoli ───
async function addRoleBlock() {
  const role = emptyRole();
  draft.roles.push(role);
  await nextTick();
  document.getElementById(`${role.key}-title`)?.focus();
}

function removeRoleBlock(role: RoleDraft) {
  draft.roles.splice(draft.roles.indexOf(role), 1);
}

// ─── Caricamento ───
onMounted(async () => {
  loading.value = editing.value;
  try {
    const [skills, project] = await Promise.all([listSkills(), projectId.value ? getProject(projectId.value) : null]);
    catalog.value = skills;
    if (project) {
      // Concluso o non mio: la modifica non è permessa, si torna al dettaglio.
      if (!project.permissions.canEdit) {
        await router.replace({ name: 'project-detail', params: { id: project.id } });
        return;
      }
      original.value = project;
      Object.assign(draft, draftFromProject(project));
      setPreview(project.imageUrl);
    }
  } catch (err) {
    formError.value = t(projectErrorKey(err));
  } finally {
    loading.value = false;
  }
});

// ─── Invio ───
const fieldError = (field: string) => (errors.value[field] ? t(errors.value[field]) : null);

async function focusFirstError() {
  await nextTick();
  const first = document.querySelector<HTMLElement>('[aria-invalid="true"]');
  first?.focus();
}

async function submit() {
  errors.value = validateDraft(draft);
  formError.value = null;
  if (Object.keys(errors.value).length) {
    formError.value = t('projects.form.errors.fixFields');
    await focusFirstError();
    return;
  }
  saving.value = true;
  try {
    const id = editing.value ? await saveEdit() : await saveNew();
    if (id) await router.push({ name: 'project-detail', params: { id } });
  } catch (err) {
    formError.value = t(projectErrorKey(err));
  } finally {
    saving.value = false;
  }
}

async function saveNew(): Promise<string | null> {
  const project = await createProject(createInput(draft));
  if (imageFile.value) {
    try {
      await uploadProjectImage(project.id, imageFile.value);
    } catch {
      // Il progetto c'è già: si prosegue in modifica per riprovare con la copertina.
      await router.replace({ name: 'project-edit', params: { id: project.id }, query: { immagine: 'non-caricata' } });
      original.value = await getProject(project.id);
      Object.assign(draft, draftFromProject(original.value));
      imageMessage.value = t('projects.form.imageNotUploaded');
      return null;
    }
  }
  return project.id;
}

async function saveEdit(): Promise<string> {
  const id = projectId.value!;
  const plan = planEdit(original.value!, draft);
  if (plan.project) await updateProject(id, plan.project);
  for (const { roleId, changes } of plan.changedRoles) await updateRole(id, roleId, changes);
  for (const role of plan.newRoles) await addRole(id, role);
  if (imageFile.value) await uploadProjectImage(id, imageFile.value);
  else if (removeImage.value) await removeProjectImage(id);
  return id;
}

function cancel() {
  if (projectId.value) void router.push({ name: 'project-detail', params: { id: projectId.value } });
  else void router.push({ name: 'home' });
}
</script>

<template>
  <section class="project-form">
    <h1>{{ editing ? t('projects.form.editTitle') : t('projects.form.newTitle') }}</h1>

    <div v-if="loading" class="loading"><ProgressSpinner :aria-label="t('projects.loading')" /></div>

    <form v-else novalidate @submit.prevent="submit">
      <!-- Copertina -->
      <div class="field">
        <span id="cover-label" class="label">{{ t('projects.form.image') }}</span>
        <div class="cover" :class="{ empty: !imagePreview }">
          <img v-if="imagePreview" :src="imagePreview" :alt="t('projects.form.imagePreview')">
          <label v-else for="cover-input" class="cover-drop">
            <strong>{{ t('projects.form.addImage') }}</strong>
            <small>{{ t('projects.form.imageHint') }}</small>
          </label>
        </div>
        <input
          id="cover-input"
          class="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-labelledby="cover-label"
          aria-describedby="cover-hint"
          @change="onImageChange"
        >
        <small id="cover-hint" class="hint">{{ t('projects.form.imageHint') }}</small>
        <div class="row">
          <Button
            v-if="imagePreview"
            as="label"
            for="cover-input"
            :label="t('projects.form.changeImage')"
            severity="secondary"
            outlined
            size="small"
          />
          <Button
            v-if="imagePreview"
            :label="t('projects.form.removeImage')"
            severity="danger"
            text
            size="small"
            @click="clearImage"
          />
        </div>
        <div aria-live="polite">
          <Message v-if="imageMessage" severity="warn" :closable="false">{{ imageMessage }}</Message>
        </div>
      </div>

      <!-- Testi -->
      <div class="field">
        <label for="project-title">{{ t('projects.form.title') }}</label>
        <InputText
          id="project-title"
          v-model="draft.title"
          :maxlength="PROJECT_LIMITS.titleMax"
          :invalid="!!fieldError('title')"
          :aria-invalid="fieldError('title') ? true : undefined"
          :aria-describedby="fieldError('title') ? 'project-title-error' : undefined"
        />
        <small v-if="fieldError('title')" id="project-title-error" class="error">{{ fieldError('title') }}</small>
      </div>

      <div class="field">
        <label for="project-description">{{ t('projects.form.description') }}</label>
        <Textarea
          id="project-description"
          v-model="draft.description"
          rows="5"
          auto-resize
          :maxlength="PROJECT_LIMITS.descriptionMax"
          :invalid="!!fieldError('description')"
          :aria-invalid="fieldError('description') ? true : undefined"
          :aria-describedby="fieldError('description') ? 'project-description-error' : undefined"
        />
        <small v-if="fieldError('description')" id="project-description-error" class="error">
          {{ fieldError('description') }}
        </small>
      </div>

      <!-- Ruoli -->
      <div class="roles-head">
        <h2 id="roles-title">{{ t('projects.form.roles') }}</h2>
        <span class="hint">{{ t('projects.form.rolesHint') }}</span>
      </div>
      <small v-if="fieldError('roles')" class="error" role="alert">{{ fieldError('roles') }}</small>

      <Fieldset
        v-for="(role, index) in draft.roles"
        :key="role.key"
        :legend="role.title.trim() || t('projects.form.roleN', { n: index + 1 })"
        class="role"
      >
        <div class="field">
          <label :for="`${role.key}-title`">{{ t('projects.form.roleTitle') }}</label>
          <InputText
            :id="`${role.key}-title`"
            v-model="role.title"
            :maxlength="PROJECT_LIMITS.roleTitleMax"
            :invalid="!!fieldError(`role.${role.key}.title`)"
            :aria-invalid="fieldError(`role.${role.key}.title`) ? true : undefined"
            :aria-describedby="fieldError(`role.${role.key}.title`) ? `${role.key}-title-error` : undefined"
          />
          <small v-if="fieldError(`role.${role.key}.title`)" :id="`${role.key}-title-error`" class="error">
            {{ fieldError(`role.${role.key}.title`) }}
          </small>
        </div>

        <div class="field">
          <label :for="`${role.key}-description`">{{ t('projects.form.roleDescription') }}</label>
          <InputText
            :id="`${role.key}-description`"
            v-model="role.description"
            :maxlength="PROJECT_LIMITS.roleDescriptionMax"
          />
        </div>

        <div class="field">
          <label :for="`${role.key}-seats`">{{ t('projects.form.seats') }}</label>
          <InputNumber
            v-model="role.seats"
            :input-id="`${role.key}-seats`"
            show-buttons
            button-layout="horizontal"
            :min="Math.max(1, role.seatsTaken)"
            :max="PROJECT_LIMITS.seatsMax"
            :invalid="!!fieldError(`role.${role.key}.seats`)"
            :aria-invalid="fieldError(`role.${role.key}.seats`) ? true : undefined"
            :aria-describedby="`${role.key}-seats-hint`"
            :increment-button-props="{ 'aria-label': t('projects.form.seatsMore') }"
            :decrement-button-props="{ 'aria-label': t('projects.form.seatsLess') }"
            class="seats"
          />
          <small :id="`${role.key}-seats-hint`" :class="fieldError(`role.${role.key}.seats`) ? 'error' : 'hint'">
            {{
              fieldError(`role.${role.key}.seats`) ??
                (role.seatsTaken > 0 ? t('projects.form.seatsTaken', { n: role.seatsTaken }) : t('projects.form.seatsHint'))
            }}
          </small>
        </div>

        <div class="field">
          <label :for="`${role.key}-skill`">{{ t('projects.form.skills') }}</label>
          <AutoComplete
            v-model="skillQuery[role.key]"
            :input-id="`${role.key}-skill`"
            :suggestions="suggestions"
            option-label="name"
            :placeholder="t('projects.form.skillsPlaceholder')"
            :disabled="role.skills.length >= PROJECT_LIMITS.skillsPerRoleMax"
            complete-on-focus
            @complete="(e) => searchSkills(role, e.query)"
            @option-select="(e) => addSkill(role, e.value)"
          >
            <template #option="{ option }">
              <span>{{ option.name }} <small class="hint">· {{ option.area.name }}</small></span>
            </template>
          </AutoComplete>
          <ul v-if="role.skills.length" class="skills">
            <li v-for="skill in role.skills" :key="skill.skillId">
              <span :id="`${role.key}-${skill.skillId}-name`" class="skill-name">{{ skill.name }}</span>
              <Select
                v-model="skill.minLevel"
                :options="levelOptions"
                option-label="label"
                option-value="value"
                :placeholder="t('skillLevel.ANY')"
                show-clear
                size="small"
                :aria-label="t('projects.form.minLevelOf', { skill: skill.name })"
              />
              <Button
                :label="t('projects.form.removeSkill')"
                :aria-label="t('projects.form.removeSkillOf', { skill: skill.name })"
                severity="secondary"
                text
                size="small"
                @click="role.skills.splice(role.skills.indexOf(skill), 1)"
              />
            </li>
          </ul>
          <small v-else class="hint">{{ t('projects.form.noSkills') }}</small>
        </div>

        <div class="role-actions">
          <Button
            v-if="!role.id"
            :label="t('projects.form.removeRole')"
            :aria-label="t('projects.form.removeRoleOf', { n: index + 1 })"
            severity="danger"
            text
            size="small"
            :disabled="draft.roles.length === 1"
            @click="removeRoleBlock(role)"
          />
          <small v-else class="hint">{{ t('projects.form.savedRoleHint') }}</small>
        </div>
      </Fieldset>

      <Button
        :label="t('projects.form.addRole')"
        severity="secondary"
        outlined
        :disabled="draft.roles.length >= PROJECT_LIMITS.rolesMax"
        @click="addRoleBlock"
      />

      <div aria-live="assertive">
        <Message v-if="formError" severity="error" :closable="false">{{ formError }}</Message>
      </div>

      <div class="actions">
        <Button :label="t('projects.form.cancel')" severity="secondary" text @click="cancel" />
        <Button
          type="submit"
          :label="editing ? t('projects.form.save') : t('projects.form.publish')"
          :loading="saving"
        />
      </div>
    </form>
  </section>
</template>

<style scoped>
.project-form {
  max-width: 40rem;
  margin: 0 auto;
  padding: 1rem 1rem 6rem;
}
h1 {
  font-size: 1.5rem;
  margin: 0 0 1rem;
}
form {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
}
.loading {
  display: grid;
  place-items: center;
  padding: 3rem;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
label,
.label {
  font-weight: 600;
}
.hint {
  color: var(--p-text-muted-color);
}
.error {
  color: var(--p-red-600);
}
.row {
  display: flex;
  gap: 0.5rem;
}
.cover {
  border-radius: 1rem;
  overflow: hidden;
}
.cover.empty {
  border: 2px dashed var(--p-content-border-color);
}
.cover img {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
}
.cover-drop {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 2.5rem 1rem;
  cursor: pointer;
  font-weight: 400;
}
/* Il campo file è nascosto alla vista: il focus da tastiera si vede sulla copertina. */
.cover:has(~ #cover-input:focus-visible) {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
.roles-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.roles-head h2 {
  margin: 0.5rem 0 0;
  font-size: 1.2rem;
}
.role :deep(.p-fieldset-content) {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.seats {
  max-width: 10rem;
}
.skills {
  list-style: none;
  margin: 0.25rem 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}
.skills li {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  padding: 0.35rem 0.6rem;
  border-radius: 0.6rem;
  background: var(--p-surface-100);
}
.skill-name {
  flex: 1;
  font-weight: 600;
}
.role-actions {
  display: flex;
  justify-content: flex-end;
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
@media (max-width: 640px) {
  /* Mobile: azioni fisse in basso, come nel wireframe. */
  .actions {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 0.75rem 1rem;
    background: var(--p-content-background);
    border-top: 1px solid var(--p-content-border-color);
    z-index: 2;
  }
  .actions :deep(.p-button) {
    flex: 1;
  }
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
