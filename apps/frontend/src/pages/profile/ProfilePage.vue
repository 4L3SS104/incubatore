<script setup lang="ts">
// U6/U7 · Profilo (RF-06, RF-07): intestazione con avatar, disponibilità per esteso, contatori e 3 schede.
// /profilo = il mio, /utenti/:id = di un'altra persona. "Invita nel progetto" (RF-11) solo a chi ha progetti con ruoli aperti.
// Segnala (RF-16) per gli altri, Nascondi / Ripristina per l'admin. Messaggio apre la chat con la persona.
import Accordion from 'primevue/accordion';
import AccordionContent from 'primevue/accordioncontent';
import AccordionHeader from 'primevue/accordionheader';
import AccordionPanel from 'primevue/accordionpanel';
import Avatar from 'primevue/avatar';
import Button from 'primevue/button';
import Message from 'primevue/message';
import ProgressSpinner from 'primevue/progressspinner';
import Tab from 'primevue/tab';
import TabList from 'primevue/tablist';
import TabPanel from 'primevue/tabpanel';
import TabPanels from 'primevue/tabpanels';
import Tabs from 'primevue/tabs';
import Tag from 'primevue/tag';
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { ApiError } from '@/api/client';
import { getProfile, getUserProjects, getUserProposals, type Profile, profileErrorKey, type ProfileProject, type ProfileSkill } from '@/api/profile';
import { getInvitableProjects, type InvitableProject } from '@/api/requests';
import AvailabilityDot from '@/components/AvailabilityDot.vue';
import MessageButton from '@/components/chat/MessageButton.vue';
import InviteDialog from '@/components/requests/InviteDialog.vue';
import ModerateButton from '@/components/ModerateButton.vue';
import ReportButton from '@/components/ReportButton.vue';
import { describeAvailability } from '@/components/profile/availability';
import StatusTag from '@/components/StatusTag.vue';
import { useAuthStore } from '@/stores/auth';

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const profile = ref<Profile | null>(null);
const projects = ref<ProfileProject[]>([]);
const proposals = ref<ProfileProject[]>([]);
const loading = ref(true);
const error = ref<string | null>(null);
const tab = ref('skills');
const invitable = ref<InvitableProject[]>([]);
const inviteOpen = ref(false);
/** Invita: non a me, non all'admin, non da admin, solo se ho progetti con ruoli aperti. */
const canInvite = computed(
  () => !!profile.value && !profile.value.isMe && profile.value.role !== 'ADMIN' && !isAdmin.value && invitable.value.length > 0,
);

const userId = computed(() => (route.name === 'my-profile' ? auth.user?.id : (route.params.id as string | undefined)));
const isAdmin = computed(() => auth.user?.role === 'ADMIN');
/** Chat: con un'altra persona (non admin), se non sono admin; non a un profilo nascosto dalla moderazione. */
const canMessage = computed(() => !!profile.value && !profile.value.isMe && !isAdmin.value && profile.value.role !== 'ADMIN' && !reduced.value);
/** Profilo nascosto dalla moderazione, visto da un'altra persona: solo il nome. */
/** RF-16: segnalare profilo e prove di un altro (non l'admin, non un profilo admin, non un profilo già nascosto). */
const canReport = computed(
  () => !!profile.value && !profile.value.isMe && !isAdmin.value && profile.value.role !== 'ADMIN' && !profile.value.hidden,
);
/** RF-16: l'admin nasconde il profilo di un altro (non di un admin; se è già nascosto lo può sempre ripristinare). */
const canModerate = computed(
  () => !!profile.value && isAdmin.value && !profile.value.isMe && (profile.value.role !== 'ADMIN' || profile.value.hidden),
);
const reduced = computed(() => !!profile.value?.hidden && !profile.value.isMe && !isAdmin.value);

const initials = computed(() => (profile.value ? `${profile.value.firstName[0] ?? ''}${profile.value.lastName[0] ?? ''}`.toUpperCase() : ''));
/** Percorso e anno: "Web Developer · 2° anno". */
const studyText = computed(() =>
  [profile.value?.studyPath?.name, profile.value?.studyYear && t('profile.year', { n: profile.value.studyYear })].filter(Boolean).join(' · '),
);
const availabilityText = computed(() => (profile.value ? describeAvailability(profile.value, t) : ''));
/** Competenze raggruppate per area, in ordine alfabetico. */
const skillGroups = computed(() => {
  const groups = new Map<string, { name: string; skills: ProfileSkill[] }>();
  for (const s of profile.value?.skills ?? []) {
    const group = groups.get(s.area.id) ?? { name: s.area.name, skills: [] };
    group.skills.push(s);
    groups.set(s.area.id, group);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, 'it'));
});

async function load(id: string | undefined) {
  if (!id) return;
  loading.value = true;
  error.value = null;
  profile.value = null;
  invitable.value = [];
  tab.value = 'skills';
  try {
    const p = await getProfile(id);
    profile.value = p;
    if (!(p.hidden && !p.isMe && !isAdmin.value)) {
      [projects.value, proposals.value] = await Promise.all([getUserProjects(id), getUserProposals(id)]);
    }
    if (!p.isMe && !isAdmin.value && p.role !== 'ADMIN') {
      invitable.value = await getInvitableProjects(id).catch(() => []);
    }
  } catch (err) {
    error.value = err instanceof ApiError && err.status === 404 ? t('profile.notFound') : t(profileErrorKey(err));
  } finally {
    loading.value = false;
  }
}

/** Dopo Nascondi / Ripristina: stessi dati, senza tornare alla prima scheda. */
async function reloadProfile() {
  if (profile.value) profile.value = await getProfile(profile.value.id);
}

async function refreshInvitable() {
  if (profile.value) invitable.value = await getInvitableProjects(profile.value.id).catch(() => invitable.value);
}

function openMyRequests() {
  void router.replace({ query: { ...route.query, richieste: '1' } });
}

function membershipLabel(p: ProfileProject): string {
  if (p.isOwner) return t('profile.owner');
  return p.current ? t('profile.current') : t('profile.past');
}

watch(userId, load, { immediate: true });
</script>

<template>
  <section class="profile">
    <ProgressSpinner v-if="loading" style="width: 2.5rem; height: 2.5rem" :aria-label="t('profile.loading')" />
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>

    <template v-else-if="profile">
      <header class="head">
        <div class="avatar">
          <Avatar v-if="profile.avatarUrl" :image="profile.avatarUrl" shape="circle" size="xlarge" aria-hidden="true" />
          <Avatar v-else :label="initials" shape="circle" size="xlarge" aria-hidden="true" />
          <AvailabilityDot v-if="!reduced" :value="profile.availability" class="avatar-badge" />
        </div>
        <div class="who">
          <h1>
            {{ profile.firstName }} {{ profile.lastName }}
            <Tag v-if="profile.role === 'DOCENTE'" :value="t('profile.teacher')" severity="info" />
          </h1>
          <p v-if="studyText" class="path">{{ studyText }}</p>
        </div>
        <div class="head-actions">
          <RouterLink v-if="profile.isMe" v-slot="{ navigate, href }" :to="{ name: 'profile-edit' }" custom>
            <Button as="a" :href="href" :label="t('profile.edit')" severity="secondary" class="no-underline" @click="navigate" />
          </RouterLink>
          <Button v-if="profile.isMe && !isAdmin" :label="t('requests.mine.title')" severity="secondary" outlined @click="openMyRequests" />
          <Button v-if="canInvite && !reduced" :label="t('requests.invite.button')" @click="inviteOpen = true" />
          <MessageButton v-if="canMessage" :user-id="profile.id" />
          <ReportButton v-if="canReport" target-type="PROFILO" :target-id="profile.id" />
          <ModerateButton
            v-if="canModerate"
            target-type="PROFILO"
            :target-id="profile.id"
            :hidden="profile.hidden"
            :name="`${profile.firstName} ${profile.lastName}`"
            @done="reloadProfile"
          />
        </div>
      </header>

      <Message v-if="reduced" severity="secondary" :closable="false">{{ t('profile.hiddenForOthers') }}</Message>

      <template v-else>
        <Message v-if="profile.hidden" severity="warn" :closable="false">
          {{ profile.isMe ? t('profile.hiddenForMe') : t('profile.hiddenForAdmin') }}
        </Message>

        <p class="bio">{{ profile.bio || t('profile.noBio') }}</p>
        <p v-if="profile.email" class="email">{{ profile.email }}</p>
        <ul v-if="profile.links.length" class="links" :aria-label="t('profile.links')">
          <li v-for="link in profile.links" :key="`${link.label}-${link.url}`">
            <a :href="link.url" target="_blank" rel="noopener noreferrer nofollow">
              {{ link.label }}<span class="sr-only"> {{ t('profile.newTab') }}</span>
            </a>
          </li>
        </ul>

        <p v-if="profile.role !== 'ADMIN'" class="availability" :class="profile.availability">
          <AvailabilityDot :value="profile.availability" />
          <span>{{ availabilityText }}</span>
        </p>

        <dl class="counts">
          <div>
            <dt>{{ t('profile.counts.skills') }}</dt>
            <dd>{{ profile.counts.skills }}</dd>
          </div>
          <div>
            <dt>{{ t('profile.counts.projects') }}</dt>
            <dd>{{ profile.counts.projects }}</dd>
          </div>
          <div>
            <dt>{{ t('profile.counts.proposals') }}</dt>
            <dd>{{ profile.counts.proposals }}</dd>
          </div>
        </dl>

        <Tabs v-model:value="tab" class="nido-tabs">
          <TabList>
            <Tab value="skills">{{ t('profile.tabs.skills') }}</Tab>
            <Tab value="projects">{{ t('profile.tabs.projects') }}</Tab>
            <Tab value="proposals">{{ t('profile.tabs.proposals') }}</Tab>
          </TabList>
          <TabPanels>
            <TabPanel value="skills">
              <p v-if="skillGroups.length === 0" class="empty">{{ t('profile.noSkills') }}</p>
              <div v-for="group in skillGroups" :key="group.name" class="area">
                <h2>{{ group.name }}</h2>
                <ul class="skills">
                  <li v-for="skill in group.skills" :key="skill.skillId">
                    <div v-if="skill.proofs.length === 0" class="skill-line">
                      <span class="skill-name">{{ skill.name }}</span>
                      <Tag :value="t(`skillLevel.${skill.level}`)" severity="secondary" />
                    </div>
                    <Accordion v-else :value="[]" multiple>
                      <AccordionPanel :value="skill.skillId">
                        <AccordionHeader>
                          <span class="skill-line">
                            <span class="skill-name">{{ skill.name }}</span>
                            <Tag :value="t(`skillLevel.${skill.level}`)" severity="secondary" />
                            <Tag v-if="skill.proven" :value="t('profile.proven')" severity="success" />
                          </span>
                        </AccordionHeader>
                        <AccordionContent>
                          <ul class="proofs" :aria-label="t('profile.proofsOf', { skill: skill.name })">
                            <li v-for="proof in skill.proofs" :key="proof.id" class="proof">
                              <img v-if="proof.imageUrl" :src="proof.imageUrl" alt="" class="proof-image">
                              <div>
                                <p class="proof-title">
                                  {{ proof.title }}
                                  <Tag v-if="proof.hidden" :value="t('profile.hiddenProof')" severity="warn" />
                                </p>
                                <div class="proof-actions">
                                  <a v-if="proof.url" :href="proof.url" target="_blank" rel="noopener noreferrer nofollow">
                                    {{ t('profile.openLink') }}<span class="sr-only">: {{ proof.title }}</span>
                                  </a>
                                  <ReportButton v-if="canReport && !proof.hidden" target-type="PROVA" :target-id="proof.id" size="small" />
                                  <ModerateButton
                                    v-if="isAdmin"
                                    target-type="PROVA"
                                    :target-id="proof.id"
                                    :hidden="proof.hidden"
                                    :name="proof.title"
                                    size="small"
                                    @done="reloadProfile"
                                  />
                                </div>
                              </div>
                            </li>
                          </ul>
                        </AccordionContent>
                      </AccordionPanel>
                    </Accordion>
                  </li>
                </ul>
              </div>
            </TabPanel>

            <TabPanel value="projects">
              <p v-if="projects.length === 0" class="empty">{{ t('profile.noProjects') }}</p>
              <ul v-else class="projects">
                <li v-for="p in projects" :key="`${p.id}-${p.joinedAt}`">
                  <RouterLink :to="{ name: 'project-detail', params: { id: p.id } }" class="project-title nido-name-link">{{ p.title }}</RouterLink>
                  <span class="project-meta">
                    <StatusTag :status="p.status" kind="project" />
                    <span>{{ membershipLabel(p) }}<template v-if="p.roleTitle"> · {{ p.roleTitle }}</template></span>
                  </span>
                </li>
              </ul>
            </TabPanel>

            <TabPanel value="proposals">
              <p v-if="proposals.length === 0" class="empty">{{ t('profile.noProposals') }}</p>
              <ul v-else class="projects">
                <li v-for="p in proposals" :key="p.id">
                  <RouterLink :to="{ name: 'project-detail', params: { id: p.id } }" class="project-title nido-name-link">{{ p.title }}</RouterLink>
                  <StatusTag :status="p.status" kind="project" />
                </li>
              </ul>
            </TabPanel>
          </TabPanels>
        </Tabs>
      </template>
      <InviteDialog
        v-if="canInvite"
        v-model:visible="inviteOpen"
        :user-id="profile.id"
        :name="`${profile.firstName} ${profile.lastName}`"
        :availability="profile.availability"
        :projects="invitable"
        @invited="refreshInvitable"
      />
    </template>
  </section>
</template>

<style scoped>
.profile {
  max-width: 48rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}
.head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
}
.avatar {
  position: relative;
}
.avatar-badge {
  position: absolute;
  right: -0.15rem;
  bottom: -0.15rem;
}
.head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.who {
  flex: 1;
  min-width: 12rem;
}
h1 {
  margin: 0;
  font-size: var(--nido-fs-xl);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.path,
.email {
  margin: 0.2rem 0 0;
  color: var(--p-text-muted-color);
}
.links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.bio {
  margin: 0;
  white-space: pre-line;
}
.availability {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0;
  padding: 0.6rem 0.9rem;
  border-radius: 0.6rem;
  border: 1px solid var(--p-content-border-color);
}
.availability.DISPONIBILE {
  background: var(--nido-success-soft);
  border-color: var(--nido-success);
  color: var(--nido-success-text);
}
.availability.POCO_DISPONIBILE {
  background: var(--nido-warn-soft);
  border-color: var(--nido-warn);
  color: var(--nido-warn-text);
}
.availability.NON_DISPONIBILE {
  background: var(--nido-danger-soft);
  border-color: var(--nido-danger-border);
  color: var(--nido-danger-text);
}
.no-underline {
  text-decoration: none;
}
.counts {
  display: flex;
  gap: 1.5rem;
  margin: 0;
}
.counts div {
  display: flex;
  flex-direction: column-reverse;
}
.counts dt {
  color: var(--p-text-muted-color);
  font-size: var(--nido-fs-sm);
}
.counts dd {
  margin: 0;
  font-size: var(--nido-fs-lg);
  font-weight: 700;
}
.area h2 {
  font-size: var(--nido-fs-md);
  margin: 1rem 0 0.5rem;
}
.skills,
.proofs,
.projects {
  list-style: none;
  margin: 0;
  padding: 0;
}
.skills > li {
  border-bottom: 1px solid var(--p-content-border-color);
}
.skills > li > .skill-line {
  padding: 0.9rem 1.1rem;
}
.skill-line {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.skill-name {
  font-weight: 600;
}
.proof {
  display: flex;
  gap: 0.75rem;
  align-items: flex-start;
  padding: 0.5rem 0;
}
.proof-image {
  width: 6rem;
  height: 4.5rem;
  object-fit: cover;
  border-radius: 0.5rem;
}
.proof-title {
  margin: 0 0 0.25rem;
  font-weight: 600;
  display: flex;
  gap: 0.4rem;
  align-items: center;
}
.proof-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem;
}
.projects li {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 0;
  border-bottom: 1px solid var(--p-content-border-color);
}
.project-title {
  font-weight: 600;
}
.project-meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  color: var(--p-text-muted-color);
}
.empty {
  color: var(--p-text-muted-color);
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
