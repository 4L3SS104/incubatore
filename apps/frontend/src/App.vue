<script setup lang="ts">
import NidoLogo from '@/components/NidoLogo.vue';
</script>

<template>
  <header class="topbar">
    <RouterLink :to="{ name: 'home' }" :aria-label="$t('nav.home')"><NidoLogo /></RouterLink>
  </header>
  <main>
    <RouterView />
  </main>
</template>

<style scoped>
.topbar {
  display: flex;
  align-items: center;
  padding: 0.75rem 1rem;
  border-bottom: 1px solid var(--p-content-border-color);
}
.topbar a {
  color: inherit;
  text-decoration: none;
}
</style>
