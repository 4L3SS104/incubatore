<script setup lang="ts">
// Segnaposto temporaneo: va sostituito dalla pagina vera (vedi mappa-pagine.md).
defineProps<{ page: string }>();
</script>

<template>
  <section class="placeholder">
    <h1>{{ page }}</h1>
    <p>{{ $t('common.todo', { page }) }}</p>
  </section>
</template>

<style scoped>
.placeholder {
  padding: 2rem 1rem;
}
</style>
