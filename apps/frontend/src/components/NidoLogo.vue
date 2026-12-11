<template>
  <span class="logo">
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true">
      <path
        d="M12 2C7.6 2 4 8.4 4 13.5 4 18.2 7.6 22 12 22s8-3.8 8-8.5C20 8.4 16.4 2 12 2z"
        fill="#f4d58d"
        stroke="#7a5c2e"
        stroke-width="1.5"
      />
    </svg>
    <span class="logo__text">{{ $t('app.name') }}</span>
  </span>
</template>

<style scoped>
.logo {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 700;
  font-size: 1.25rem;
}
</style>
