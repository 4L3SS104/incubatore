<script setup lang="ts">
/**
 * Scheda Team del dettaglio progetto (RF-12): membri attivi con il ruolo, sezione "Ex membri" con il ruolo
 * avuto, "Rimuovi" (proprietario) ed "Esci dal progetto" (membro), sempre con la motivazione.
 * Stile delle righe come il riquadro "Team" del frame Figma D2.
 */
import Button from 'primevue/button';
import Menu from 'primevue/menu';
import type { MenuItem } from 'primevue/menuitem';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { getTeam, leaveProject, memberErrorKey, removeMember, type Team, type TeamMember } from '@/api/members';
import type { ProjectDetail } from '@/api/projects';
import AvailabilityDot from '@/components/AvailabilityDot.vue';
import ReasonDialog from '@/components/ReasonDialog.vue';
import { canLeave, canRemove } from '@/pages/projects/team-actions';
import { formatDate } from '@/utils/relative-time';

const props = defineProps<{ project: ProjectDetail }>();
const emit = defineEmits<{ changed: [] }>();
const { t } = useI18n();

const team = ref<Team | null>(null);
const loadError = ref<string | null>(null);
const done = ref('');

async function load() {
  loadError.value = null;
  try {
    team.value = await getTeam(props.project.id);
  } catch (err) {
    loadError.value = t(memberErrorKey(err));
  }
}
// Si ricarica quando cambia il progetto (es. dopo un passaggio di proprietà o un ingresso).
watch(() => props.project, load, { immediate: true });

const name = (m: TeamMember) => `${m.user.firstName} ${m.user.lastName}`;
const initials = (m: TeamMember) => `${m.user.firstName[0] ?? ''}${m.user.lastName[0] ?? ''}`.toUpperCase();
const subtitle = (m: TeamMember) => (m.isOwner ? t('projects.detail.owner') : (m.roleTitle ?? t('members.noRole')));

// ─── Rimuovi (menu sulla riga) ───

const menu = ref<InstanceType<typeof Menu> | null>(null);
const target = ref<TeamMember | null>(null);
const removeOpen = ref(false);
const busy = ref(false);
const actionError = ref<string | null>(null);

const menuItems = computed<MenuItem[]>(() => [
  { label: t('members.remove'), command: () => openRemove() },
]);
function openMenu(event: MouseEvent, member: TeamMember) {
  target.value = member;
  menu.value?.toggle(event);
}
function openRemove() {
  actionError.value = null;
  removeOpen.value = true;
}
async function confirmRemove(reason: string | undefined) {
  if (!reason || !target.value) return;
  busy.value = true;
  actionError.value = null;
  try {
    await removeMember(props.project.id, target.value.user.id, reason);
    removeOpen.value = false;
    done.value = t('members.removed', { name: name(target.value) });
    emit('changed');
  } catch (err) {
    actionError.value = t(memberErrorKey(err));
  } finally {
    busy.value = false;
  }
}

// ─── Esci dal progetto ───

const leaveOpen = ref(false);
async function confirmLeave(reason: string | undefined) {
  if (!reason) return;
  busy.value = true;
  actionError.value = null;
  try {
    await leaveProject(props.project.id, reason);
    leaveOpen.value = false;
    done.value = t('members.left', { project: props.project.title });
    emit('changed');
  } catch (err) {
    actionError.value = t(memberErrorKey(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <section class="team" :aria-busy="!team && !loadError">
    <div aria-live="polite">
      <Message v-if="done" severity="success" :closable="false">{{ done }}</Message>
    </div>
    <Message v-if="loadError" severity="error" :closable="false">{{ loadError }}</Message>
    <ProgressSpinner v-else-if="!team" style="width: 2rem; height: 2rem" :aria-label="t('projects.loading')" />

    <template v-else>
      <h2>{{ t('members.title', { count: team.active.length }) }}</h2>
      <ul class="members">
        <li v-for="m in team.active" :key="m.user.id" class="member">
          <span class="avatar" aria-hidden="true">
            <img v-if="m.user.avatarUrl" :src="m.user.avatarUrl" alt="">
            <template v-else>{{ initials(m) }}</template>
            <AvailabilityDot class="dot" :value="m.user.availability" />
          </span>
          <span class="text">
            <RouterLink :to="{ name: 'user-profile', params: { id: m.user.id } }" class="name">{{ name(m) }}</RouterLink>
            <span class="sub">{{ subtitle(m) }}</span>
          </span>
          <Button
            v-if="canRemove(project, m)"
            type="button"
            :label="'⋯'"
            text
            severity="secondary"
            class="more"
            :aria-label="t('members.actionsFor', { name: name(m) })"
            aria-haspopup="menu"
            aria-controls="member-menu"
            @click="(e: MouseEvent) => openMenu(e, m)"
          />
        </li>
      </ul>
      <Menu id="member-menu" ref="menu" :model="menuItems" popup />

      <Button
        v-if="canLeave(project)"
        :label="t('members.leave')"
        severity="danger"
        outlined
        class="leave"
        @click="(actionError = null), (leaveOpen = true)"
      />

      <template v-if="team.past.length">
        <h3>{{ t('members.past') }}</h3>
        <ul class="members past">
          <li v-for="m in team.past" :key="`${m.user.id}-${m.leftAt}`" class="member">
            <span class="avatar" aria-hidden="true">{{ initials(m) }}</span>
            <span class="text">
              <RouterLink :to="{ name: 'user-profile', params: { id: m.user.id } }" class="name">{{ name(m) }}</RouterLink>
              <span class="sub">
                {{ m.roleTitle ?? t('members.noRole') }} · {{ t('members.leftOn', { date: formatDate(m.leftAt!) }) }}
              </span>
            </span>
          </li>
        </ul>
      </template>
    </template>

    <ReasonDialog
      v-model:visible="removeOpen"
      :title="t('members.removeTitle', { name: target ? name(target) : '' })"
      :description="t('members.removeDescription', { name: target ? name(target) : '' })"
      :confirm-label="t('members.removeConfirm')"
      required
      :error="actionError"
      :loading="busy"
      @confirm="confirmRemove"
    />
    <ReasonDialog
      v-model:visible="leaveOpen"
      :title="t('members.leaveTitle')"
      :description="t('members.leaveDescription', { project: project.title })"
      :confirm-label="t('members.leaveConfirm')"
      required
      :error="actionError"
      :loading="busy"
      @confirm="confirmLeave"
    />
  </section>
</template>

<style scoped>
.team {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
h2,
h3 {
  margin: 0;
  font-size: var(--nido-fs-md);
  font-weight: 700;
}
h3 {
  margin-top: 8px;
  color: var(--nido-text-muted);
}
.members {
  list-style: none;
  margin: 0;
  padding: 6px 14px;
  border: 1px solid var(--nido-border);
  border-radius: var(--nido-radius-card);
  background: var(--nido-surface);
}
.member {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 0;
}
.member + .member {
  border-top: 1px solid var(--nido-border);
}
.avatar {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: var(--nido-accent-soft);
  font-size: var(--nido-fs-xs);
  font-weight: 600;
}
.avatar img {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}
.past .avatar {
  background: var(--nido-neutral-soft);
  color: var(--nido-text-muted);
}
.dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
}
.text {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.name {
  color: var(--nido-text);
  font-size: var(--nido-fs-sm);
  font-weight: 600;
  text-decoration: none;
}
.name:hover,
.name:focus-visible {
  text-decoration: underline;
}
.sub {
  color: var(--nido-text-muted);
  font-size: var(--nido-fs-xs);
}
.more {
  font-size: var(--nido-fs-lg);
  line-height: 1;
}
.leave {
  align-self: flex-start;
}
</style>
