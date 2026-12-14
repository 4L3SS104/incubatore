<script setup lang="ts">
/**
 * M2 · "Invita nel progetto" (RF-11): progetto (solo i miei con ruoli aperti) → ruolo → messaggio facoltativo.
 * Persona non disponibile o già invitata nel progetto: avviso, non blocco.
 */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import Message from 'primevue/message';
import Select from 'primevue/select';
import Textarea from 'primevue/textarea';
import { computed, ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Availability } from '@/api/projects';
import { type InvitableProject, inviteToRole, type InviteWarning, REQUEST_LIMITS, requestErrorKey } from '@/api/requests';

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{ userId: string; name: string; availability: Availability; projects: InvitableProject[] }>();
const emit = defineEmits<{ invited: [] }>();
const { t } = useI18n();
const id = useId();

const projectId = ref<string | null>(null);
const roleId = ref<string | null>(null);
const message = ref('');
const error = ref<string | null>(null);
const sentWarnings = ref<InviteWarning[] | null>(null);
const busy = ref(false);

watch(visible, (open) => {
  if (!open) return;
  const usable = props.projects.filter((p) => !p.userIsMember);
  projectId.value = usable.length === 1 ? usable[0].id : null;
  roleId.value = null;
  message.value = '';
  error.value = null;
  sentWarnings.value = null;
});

const project = computed(() => props.projects.find((p) => p.id === projectId.value) ?? null);
const projectOptions = computed(() =>
  props.projects.map((p) => ({
    value: p.id,
    label: p.userIsMember ? t('requests.invite.alreadyMemberOption', { title: p.title }) : p.title,
    disabled: p.userIsMember,
  })),
);
const roleOptions = computed(() =>
  (project.value?.roles ?? []).map((r) => ({
    value: r.id,
    label: r.alreadyInvited
      ? t('requests.invite.alreadyInvitedOption', { title: r.title })
      : t('requests.invite.roleOption', { title: r.title, n: r.seatsFree }),
    disabled: r.alreadyInvited,
  })),
);
const invitedElsewhere = computed(() => project.value?.roles.some((r) => r.alreadyInvited) ?? false);

watch(projectId, () => {
  const free = roleOptions.value.filter((r) => !r.disabled);
  roleId.value = free.length === 1 ? free[0].value : null;
});

async function send() {
  if (!roleId.value) {
    error.value = t('requests.invite.chooseRole');
    return;
  }
  busy.value = true;
  error.value = null;
  try {
    const res = await inviteToRole(roleId.value, props.userId, message.value.trim() || null);
    sentWarnings.value = res.warnings;
    emit('invited');
  } catch (err) {
    error.value = t(requestErrorKey(err));
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:visible="visible" modal :header="t('requests.invite.title', { name })" :style="{ width: 'min(32rem, 95vw)' }">
    <div v-if="sentWarnings" class="form" aria-live="polite">
      <Message severity="success" :closable="false">{{ t('requests.invite.sent', { name }) }}</Message>
      <Message v-for="w in sentWarnings" :key="w" severity="warn" :closable="false">{{ t(`requests.invite.warnings.${w}`) }}</Message>
      <div class="actions">
        <Button :label="t('requests.close')" @click="visible = false" />
      </div>
    </div>

    <form v-else class="form" novalidate @submit.prevent="send">
      <Message v-if="availability === 'NON_DISPONIBILE'" severity="warn" :closable="false">
        {{ t('requests.invite.warnings.NON_DISPONIBILE') }}
      </Message>
      <div class="field">
        <label :for="`${id}-project`">{{ t('requests.invite.project') }}</label>
        <Select
          v-model="projectId"
          :input-id="`${id}-project`"
          :options="projectOptions"
          option-label="label"
          option-value="value"
          option-disabled="disabled"
          :placeholder="t('requests.invite.choose')"
        />
      </div>
      <div class="field">
        <label :for="`${id}-role`">{{ t('requests.invite.role') }}</label>
        <Select
          v-model="roleId"
          :input-id="`${id}-role`"
          :options="roleOptions"
          option-label="label"
          option-value="value"
          option-disabled="disabled"
          :disabled="!project"
          :placeholder="t('requests.invite.choose')"
        />
      </div>
      <Message v-if="invitedElsewhere" severity="warn" :closable="false">
        {{ t('requests.invite.warnings.ALREADY_INVITED_TO_PROJECT') }}
      </Message>
      <div class="field">
        <label :for="`${id}-message`">{{ t('requests.invite.message') }}</label>
        <Textarea :id="`${id}-message`" v-model="message" rows="4" auto-resize :maxlength="REQUEST_LIMITS.messageMax" />
      </div>
      <div aria-live="polite">
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
      </div>
      <div class="actions">
        <Button :label="t('requests.cancel')" severity="secondary" text @click="visible = false" />
        <Button type="submit" :label="t('requests.invite.send')" :loading="busy" />
      </div>
    </form>
  </Dialog>
</template>

<style scoped>
.form {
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
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
