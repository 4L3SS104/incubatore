import Aura from '@primeuix/themes/aura';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import PrimeVue from 'primevue/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as reportsApi from '@/api/reports';
import { i18n } from '@/i18n';
import ReportsPage from './ReportsPage.vue';

vi.mock('@/api/reports', async (importOriginal) => ({
  ...(await importOriginal<typeof reportsApi>()),
  listReports: vi.fn(),
  getReport: vi.fn(),
}));

const api = vi.mocked(reportsApi);

describe('ReportsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.listReports.mockResolvedValue([]);
  });

  it('il filtro per tipo mostra "Tutti i tipi" quando non è scelto un tipo (non resta vuoto)', async () => {
    const wrapper = mount(ReportsPage, {
      global: { plugins: [createPinia(), i18n, [PrimeVue, { theme: { preset: Aura } }]], stubs: { RouterLink: true } },
      attachTo: document.body,
    });
    await flushPromises();

    expect(api.listReports).toHaveBeenCalledWith({ status: 'APERTA', targetType: undefined });
    expect(wrapper.find('.type .p-select-label').text()).toBe('Tutti i tipi');
    wrapper.unmount();
  });
});
