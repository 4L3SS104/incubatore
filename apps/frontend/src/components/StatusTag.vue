<script setup lang="ts">
/** Stato del progetto o del ruolo come etichetta: testo sempre visibile, il colore aiuta soltanto. */
import Tag from 'primevue/tag';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { ProjectStatus, RoleStatus } from '@/api/projects';

const props = defineProps<{ status: ProjectStatus | RoleStatus; kind?: 'project' | 'role' }>();
const { t } = useI18n();

const SEVERITY: Record<string, 'success' | 'warn' | 'secondary'> = {
  APERTO: 'success',
  IN_LAVORAZIONE: 'warn',
  CONCLUSO: 'secondary',
  CHIUSO: 'secondary',
};
const label = computed(() => t(`${props.kind === 'role' ? 'roleStatus' : 'projectStatus'}.${props.status}`));
</script>

<template>
  <Tag :value="label" :severity="SEVERITY[status]" />
</template>
