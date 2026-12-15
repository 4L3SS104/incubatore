/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue';
  const component: DefineComponent<object, object, unknown>;
  export default component;
}

interface ImportMetaEnv {
  /** Chiave della Community License di PrimeUI (PrimeVue 5); vuota = banner "Invalid PrimeUI License". */
  readonly VITE_PRIMEUI_LICENSE?: string;
}
