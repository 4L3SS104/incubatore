import { mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';
import { i18n } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import AccountMenu from './AccountMenu.vue';

vi.mock('vue-router', () => ({ useRouter: () => ({}), useRoute: () => ({ query: {} }) }));

describe('AccountMenu', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('mostra le iniziali senza foto, e la foto appena viene caricata', async () => {
    const auth = useAuthStore();
    auth.user = {
      id: '1',
      email: 'giulia.bianchi@studenti.itsincom.it',
      firstName: 'Giulia',
      lastName: 'Bianchi',
      role: 'STUDENTE',
      status: 'ATTIVO',
      onboardingDoneAt: null,
      avatarUrl: null,
    };
    const wrapper = mount(AccountMenu, { global: { plugins: [i18n], stubs: { Menu: true } } });
    const button = wrapper.get('button');
    expect(button.text()).toBe('GB');
    expect(button.find('img').exists()).toBe(false);

    auth.user.avatarUrl = '/api/users/1/avatar?v=a';
    await nextTick();
    expect(button.get('img').attributes('src')).toBe('/api/users/1/avatar?v=a');
    expect(button.text()).toBe('');
  });
});
