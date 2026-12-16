import Aura from '@primeuix/themes/aura';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import PrimeVue from 'primevue/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { i18n } from '@/i18n';
import AdminLayout from './AdminLayout.vue';

vi.mock('@/api/admin', () => ({ getAdminCounts: vi.fn().mockResolvedValue({ pendingUsers: 0, pendingSkills: 0, openReports: 0 }) }));

const Page = defineComponent({ template: '<p>pagina</p>' });
const names = ['admin-dashboard', 'admin-approvals', 'admin-users', 'admin-domains', 'admin-catalogs', 'admin-reports', 'admin-log'];

describe('AdminLayout', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('su mobile il menu scorre fino alla voce della pagina aperta (non resta nascosta a destra)', async () => {
    const scrolled: string[] = [];
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      scrolled.push(this.textContent?.trim() ?? '');
    });
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/admin', component: AdminLayout, children: names.map((name) => ({ path: name, name, component: Page })) }],
    });
    await router.push({ name: 'admin-log' });
    const wrapper = mount({ template: '<RouterView />' }, {
      global: { plugins: [router, createPinia(), i18n, [PrimeVue, { theme: { preset: Aura } }]] },
      attachTo: document.body,
    });
    await flushPromises();

    expect(scrolled).toContain('Log admin');
    wrapper.unmount();
  });
});
