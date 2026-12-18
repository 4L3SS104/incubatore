<script setup lang="ts">
/** RN-05 · Informativa sulla privacy: pagina pubblica, da accettare alla registrazione. I testi stanno in it.json. */
import { useI18n } from 'vue-i18n';

interface Section {
  title: string;
  items: string[];
}

const { t, tm, rt } = useI18n();
const sections = tm('privacy.sections') as Section[];
</script>

<template>
  <article class="privacy">
    <h1>{{ t('privacy.title') }}</h1>
    <p class="updated">{{ t('privacy.updated') }}</p>
    <p>{{ t('privacy.intro') }}</p>
    <section v-for="(section, i) in sections" :key="i">
      <h2>{{ rt(section.title) }}</h2>
      <ul>
        <li v-for="(item, j) in section.items" :key="j">{{ rt(item) }}</li>
      </ul>
    </section>
  </article>
</template>

<style scoped>
.privacy {
  max-width: 44rem;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
}
h1 {
  margin: 0;
  font-size: var(--nido-fs-xl);
}
h2 {
  margin: 1.5rem 0 0.5rem;
  font-size: var(--nido-fs-lg);
}
.updated {
  margin: 0.25rem 0 1rem;
  color: var(--p-text-muted-color);
}
ul {
  margin: 0;
  padding-left: 1.25rem;
}
li {
  margin-bottom: 0.4rem;
}
</style>
