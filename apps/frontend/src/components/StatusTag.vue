<script setup lang="ts">
/**
 * Stato del progetto, del ruolo o di una richiesta come nel design Figma ("Tag/Aperto"):
 * pillola con pallino colorato. Il testo c'è sempre: il colore aiuta soltanto.
 */
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ProjectStatus, RoleStatus } from '@/api/projects';
import type { RequestStatus } from '@/api/requests';

const props = defineProps<{ status: ProjectStatus | RoleStatus | RequestStatus; kind?: 'project' | 'role' | 'request' }>();
const { t } = useI18n();

const TONE: Record<string, 'success' | 'warn' | 'neutral' | 'danger'> = {
  IDEA: 'success',
  APERTO: 'success',
  IN_CORSO: 'warn',
  CONCLUSO: 'neutral',
  ABBANDONATO: 'danger',
  CHIUSO: 'neutral',
  IN_ATTESA: 'warn',
  ACCETTATA: 'success',
  RIFIUTATA: 'danger',
  RITIRATA: 'neutral',
  SCADUTA: 'neutral',
  ANNULLATA: 'neutral',
};
const PREFIX = { project: 'projectStatus', role: 'roleStatus', request: 'requestStatus' } as const;
const label = computed(() => t(`${PREFIX[props.kind ?? 'project']}.${props.status}`));
</script>

<template>
  <span class="status" :class="TONE[status] ?? 'neutral'">
    <span class="dot" aria-hidden="true" />
    {{ label }}
  </span>
</template>

<style scoped>
.status {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--nido-radius-pill);
  font-size: var(--nido-fs-2xs);
  font-weight: 600;
  line-height: normal;
  white-space: nowrap;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
}
.success {
  background: var(--nido-success-soft);
  color: var(--nido-success-text);
}
.warn {
  background: var(--nido-warn-soft);
  color: var(--nido-warn-text);
}
.neutral {
  background: var(--nido-neutral-soft);
  color: var(--nido-text-muted);
}
.danger {
  background: var(--nido-danger-soft);
  color: var(--nido-danger-text);
}
</style>
