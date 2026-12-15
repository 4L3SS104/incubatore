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
    theme: { preset: NidoPreset, options: { darkModeSelector: false } },
    // Community License di PrimeUI (gratuita per studenti), da `.env`: vedi README, "Licenza PrimeVue".
    license: import.meta.env.VITE_PRIMEUI_LICENSE || undefined,
  })
  .mount('#app');
