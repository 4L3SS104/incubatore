<script setup lang="ts">
/** M2 · "Gestisci ruolo / posti" (RF-09): posti (mai sotto gli occupati), chiudi o riapri il ruolo. */
import Button from 'primevue/button';
import Dialog from 'primevue/dialog';
import InputNumber from 'primevue/inputnumber';
import Message from 'primevue/message';
import { ref, useId, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import {
  closeRole,
  PROJECT_LIMITS,
  projectErrorKey,
  type ProjectDetail,
  type ProjectRole,
  reopenRole,
  updateRole,
} from '@/api/projects';

const visible = defineModel<boolean>('visible', { required: true });
const props = defineProps<{ projectId: string; role: ProjectRole | null }>();
const emit = defineEmits<{ updated: [project: ProjectDetail] }>();

const { t } = useI18n();
const id = useId();
const seats = ref(1);
const error = ref<string | null>(null);
const done = ref<string | null>(null);
const busy = ref(false);

watch(visible, (open) => {
  if (open && props.role) {
    seats.value = props.role.seats;
    error.value = done.value = null;
  }
});

async function run(action: () => Promise<ProjectDetail>) {
  busy.value = true;
  error.value = done.value = null;
  try {
    emit('updated', await action());
    done.value = t('projects.detail.roleSaved');
  } catch (err) {
    error.value = t(projectErrorKey(err));
  } finally {
    busy.value = false;
  }
}

const saveSeats = () => run(() => updateRole(props.projectId, props.role!.id, { seats: seats.value }));
const close = () => run(() => closeRole(props.projectId, props.role!.id));
const reopen = () => run(() => reopenRole(props.projectId, props.role!.id));
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="role ? t('projects.detail.roleDialog.title', { role: role.title }) : ''"
    :style="{ width: 'min(28rem, 95vw)' }"
  >
    <div v-if="role" class="content">
      <form class="seats" novalidate @submit.prevent="saveSeats">
        <label :for="`${id}-seats`">{{ t('projects.detail.roleDialog.seats') }}</label>
        <div class="row">
          <InputNumber
            v-model="seats"
            :input-id="`${id}-seats`"
            show-buttons
            button-layout="horizontal"
            :min="Math.max(1, role.seatsTaken)"
            :max="PROJECT_LIMITS.seatsMax"
            :aria-describedby="`${id}-seats-hint`"
            :increment-button-props="{ 'aria-label': t('projects.form.seatsMore') }"
            :decrement-button-props="{ 'aria-label': t('projects.form.seatsLess') }"
          />
          <Button
            type="submit"
            :label="t('projects.detail.roleDialog.saveSeats')"
            :disabled="seats === role.seats"
            :loading="busy"
          />
        </div>
        <small :id="`${id}-seats-hint`" class="hint">
          {{ t('projects.detail.roleDialog.seatsHint', { taken: role.seatsTaken }) }}
        </small>
      </form>

      <div class="status">
        <template v-if="role.status === 'APERTO'">
          <p class="hint">{{ t('projects.detail.roleDialog.closeHint') }}</p>
          <Button :label="t('projects.detail.roleDialog.close')" severity="danger" outlined :disabled="busy" @click="close" />
        </template>
        <Button
          v-else
          :label="t('projects.detail.roleDialog.reopen')"
          severity="secondary"
          outlined
          :disabled="busy || role.seatsFree === 0"
          @click="reopen"
        />
      </div>

      <div aria-live="polite">
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
        <Message v-else-if="done" severity="success" :closable="false">{{ done }}</Message>
      </div>

      <div class="actions">
        <Button :label="t('projects.detail.roleDialog.done')" severity="secondary" text @click="visible = false" />
      </div>
    </div>
  </Dialog>
</template>

<style scoped>
.content {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}
.seats {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
label {
  font-weight: 600;
}
.row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;
}
.hint {
  margin: 0;
  color: var(--p-text-muted-color);
}
.status {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
}
.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
