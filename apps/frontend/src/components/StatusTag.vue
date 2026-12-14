<script setup lang="ts">
/** Stato del progetto o del ruolo come etichetta: testo sempre visibile, il colore aiuta soltanto. */
import Tag from 'primevue/tag';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ProjectStatus, RoleStatus } from '@/api/projects';
import type { RequestStatus } from '@/api/requests';

const props = defineProps<{ status: ProjectStatus | RoleStatus | RequestStatus; kind?: 'project' | 'role' | 'request' }>();
const { t } = useI18n();

const SEVERITY: Record<string, 'success' | 'warn' | 'secondary' | 'danger' | 'info'> = {
  APERTO: 'success',
  IN_LAVORAZIONE: 'warn',
  CONCLUSO: 'secondary',
  CHIUSO: 'secondary',
  IN_ATTESA: 'warn',
  ACCETTATA: 'success',
  RIFIUTATA: 'danger',
  RITIRATA: 'secondary',
  SCADUTA: 'secondary',
  ANNULLATA: 'secondary',
};
const PREFIX = { project: 'projectStatus', role: 'roleStatus', request: 'requestStatus' } as const;
const label = computed(() => t(`${PREFIX[props.kind ?? 'project']}.${props.status}`));
</script>

<template>
  <Tag :value="label" :severity="SEVERITY[status]" />
</template>
