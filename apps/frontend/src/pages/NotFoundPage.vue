<template>
  <section class="not-found">
    <h1>{{ $t('common.notFound') }}</h1>
    <RouterLink :to="{ name: 'home' }">{{ $t('common.backHome') }}</RouterLink>
  </section>
</template>

<style scoped>
.not-found {
  padding: 2rem 1rem;
}
</style>
