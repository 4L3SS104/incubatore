import '@fontsource-variable/inter';
import { createPinia } from 'pinia';
import PrimeVue from 'primevue/config';
import { createApp } from 'vue';
import App from './App.vue';
import { i18n } from './i18n';
import { router } from './router';
import { NidoPreset } from './theme';
import './style.css';

createApp(App)
  .use(createPinia())
  .use(router)
  .use(i18n)
  .use(PrimeVue, {
    // Solo modalità notte: lo schema `dark` del preset vale sotto `<html class="nido-dark">` (index.html).
    theme: { preset: NidoPreset, options: { darkModeSelector: '.nido-dark' } },
  })
  .mount('#app');
