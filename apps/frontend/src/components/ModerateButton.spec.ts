import { flushPromises, mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hideContent, restoreContent } from '@/api/reports';
import { i18n } from '@/i18n';
import ModerateButton from './ModerateButton.vue';

vi.mock('@/api/reports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reports')>()),
  hideContent: vi.fn(),
  restoreContent: vi.fn(),
}));

const ReasonDialog = { name: 'ReasonDialog', props: ['visible', 'title', 'error', 'required'], emits: ['confirm', 'update:visible'], template: '<div />' };
const button = (hidden: boolean) =>
  mount(ModerateButton, {
    props: { targetType: 'PROGETTO', targetId: 'p1', hidden, name: 'Bot orari treni' },
    global: { plugins: [PrimeVue, i18n], stubs: { ReasonDialog } },
  });

describe('ModerateButton (RF-16)', () => {
  beforeEach(() => vi.resetAllMocks());

  it.each([
    [false, 'Nascondi progetto', hideContent],
    [true, 'Ripristina progetto', restoreContent],
  ] as const)('nascosto = %s: "%s" chiede il motivo e poi avvisa chi lo usa', async (hidden, label, call) => {
    const w = button(hidden);
    expect(w.get('button').text()).toBe(label);
    expect(w.get('button').attributes('aria-label')).toBe(`${label}: Bot orari treni`);
    await w.get('button').trigger('click');
    const dialog = w.getComponent(ReasonDialog);
    expect(dialog.props()).toMatchObject({ visible: true, title: label });
    dialog.vm.$emit('confirm', 'Motivo');
    await flushPromises();
    expect(call).toHaveBeenCalledWith('PROGETTO', 'p1', 'Motivo');
    expect(dialog.props('visible')).toBe(false);
    expect(w.emitted('done')).toHaveLength(1);
  });

  it('errore del backend: la finestra resta aperta con il messaggio', async () => {
    vi.mocked(hideContent).mockRejectedValue(new Error('rete'));
    const w = button(false);
    await w.get('button').trigger('click');
    const dialog = w.getComponent(ReasonDialog);
    dialog.vm.$emit('confirm', 'Motivo');
    await flushPromises();
    expect(dialog.props()).toMatchObject({ visible: true, error: i18n.global.t('reports.errors.generic') });
    expect(w.emitted('done')).toBeUndefined();
  });
});
