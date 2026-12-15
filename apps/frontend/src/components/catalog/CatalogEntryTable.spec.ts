import Aura from '@primeuix/themes/aura';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import PrimeVue from 'primevue/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as catalogApi from '@/api/catalog';
import { i18n } from '@/i18n';
import CatalogEntryTable from './CatalogEntryTable.vue';

vi.mock('@/api/catalog', () => ({
  adminListEntries: vi.fn(),
  adminCreateEntry: vi.fn(),
  adminUpdateEntry: vi.fn(),
}));

const api = vi.mocked(catalogApi);

function render() {
  return mount(CatalogEntryTable, {
    props: { kind: 'study-paths' },
    global: { plugins: [createPinia(), i18n, [PrimeVue, { theme: { preset: Aura } }]] },
    attachTo: document.body,
  });
}

describe('CatalogEntryTable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.adminListEntries.mockResolvedValue([
      { id: '1', name: 'Web Developer', active: true },
      { id: '2', name: 'Vecchio percorso', active: false },
    ]);
  });

  it('mostra le voci con lo stato scritto, non solo con il colore', async () => {
    const wrapper = render();
    await flushPromises();

    expect(api.adminListEntries).toHaveBeenCalledWith('study-paths');
    expect(wrapper.text()).toContain('Web Developer');
    expect(wrapper.text()).toContain('Attiva');
    expect(wrapper.text()).toContain('Disattivata');
    wrapper.unmount();
  });

  it('aggiunge una voce e conferma con un messaggio', async () => {
    api.adminCreateEntry.mockResolvedValue({ id: '3', name: 'Data Analyst', active: true });
    const wrapper = render();
    await flushPromises();

    await wrapper.get('#new-study-paths').setValue('  Data Analyst ');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(api.adminCreateEntry).toHaveBeenCalledWith('study-paths', 'Data Analyst');
    expect(wrapper.text()).toContain('Voce aggiunta: Data Analyst.');
    wrapper.unmount();
  });

  it('nome vuoto: errore sul campo, nessuna chiamata', async () => {
    const wrapper = render();
    await flushPromises();

    await wrapper.get('form').trigger('submit');

    expect(api.adminCreateEntry).not.toHaveBeenCalled();
    expect(wrapper.get('#new-study-paths').attributes('aria-invalid')).toBe('true');
    expect(wrapper.text()).toContain('Campo obbligatorio');
    wrapper.unmount();
  });

  it('il doppione rifiutato dal backend si legge in chiaro', async () => {
    const { ApiError } = await vi.importActual<typeof import('@/api/client')>('@/api/client');
    const err = new ApiError(409, JSON.stringify({ code: 'NAME_ALREADY_EXISTS' }) as never);
    Object.defineProperty(err, 'code', { value: 'NAME_ALREADY_EXISTS' });
    api.adminCreateEntry.mockRejectedValue(err);
    const wrapper = render();
    await flushPromises();

    await wrapper.get('#new-study-paths').setValue('web developer');
    await wrapper.get('form').trigger('submit');
    await flushPromises();

    expect(wrapper.text()).toContain('Esiste già una voce con questo nome.');
    wrapper.unmount();
  });
});
