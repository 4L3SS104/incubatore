import Aura from '@primeuix/themes/aura';
import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { openConversation } from '@/api/chat';
import { i18n } from '@/i18n';
import MessageButton from './MessageButton.vue';

vi.mock('@/api/chat', () => ({ openConversation: vi.fn().mockResolvedValue({ id: 'c1' }) }));

describe('MessageButton', () => {
  it('"Messaggio" apre (o crea) la chat con la persona e ci porta dentro', async () => {
    const Empty = defineComponent({ template: '<p />' });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: '/', component: Empty },
        { path: '/chat/:id', name: 'chat-thread', component: Empty },
      ],
    });
    await router.push('/');
    const wrapper = mount(MessageButton, {
      props: { userId: 'u2' },
      global: { plugins: [router, i18n, [PrimeVue, { theme: { preset: Aura } }]] },
    });

    expect(wrapper.text()).toBe('Messaggio');
    await wrapper.get('button').trigger('click');
    await flushPromises();
    expect(openConversation).toHaveBeenCalledWith('u2');
    expect(router.currentRoute.value.fullPath).toBe('/chat/c1');
  });
});
