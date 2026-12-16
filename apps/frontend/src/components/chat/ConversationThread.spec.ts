import Aura from '@primeuix/themes/aura';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import PrimeVue from 'primevue/config';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type ChatMessage, type Conversation, getConversation, getMessages, markConversationRead, sendMessage } from '@/api/chat';
import { i18n } from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { useChatStore } from '@/stores/chat';
import ConversationThread from './ConversationThread.vue';

vi.mock('@/api/chat', () => ({
  MESSAGE_MAX_LENGTH: 2000,
  getConversation: vi.fn(),
  getMessages: vi.fn(),
  sendMessage: vi.fn(),
  markConversationRead: vi.fn().mockResolvedValue(undefined),
  getChatUnreadCount: vi.fn().mockResolvedValue({ unreadCount: 0 }),
}));
vi.mock('socket.io-client', () => ({ io: () => ({ on: vi.fn(), disconnect: vi.fn() }) }));

// Il campo che cresce con il testo (Textarea autoResize) usa ResizeObserver, che jsdom non ha.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as unknown as typeof ResizeObserver;

const C = 'c1';
const conversation = (overrides: Partial<Conversation> = {}): Conversation => ({
  id: C,
  other: { id: 'other', firstName: 'Luca', lastName: 'Verdi', role: 'STUDENTE', availability: 'DISPONIBILE', avatarUrl: null },
  canWrite: true,
  unreadCount: 0,
  lastMessage: null,
  lastMessageAt: null,
  ...overrides,
});
const message = (id: string, senderId: string, body: string): ChatMessage => ({
  id,
  conversationId: C,
  senderId,
  body,
  status: 'VISIBILE',
  createdAt: new Date().toISOString(),
});

function mountThread() {
  return mount(ConversationThread, {
    props: { conversationId: C },
    global: { plugins: [i18n, [PrimeVue, { theme: { preset: Aura } }]], stubs: { RouterLink: { template: '<a><slot /></a>' } } },
    attachTo: document.body,
  });
}

describe('ConversationThread (chat base)', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    vi.clearAllMocks();
    useAuthStore().user = { id: 'me', role: 'STUDENTE' } as never;
    vi.mocked(getConversation).mockResolvedValue(conversation());
    vi.mocked(getMessages).mockResolvedValue({ items: [message('m1', 'other', 'Ciao!'), message('m2', 'me', 'Ciao Luca')], nextCursor: null });
  });

  it('mostra i messaggi, i miei a destra, e segna la chat come letta', async () => {
    const wrapper = mountThread();
    await flushPromises();
    const bubbles = wrapper.findAll('.bubble');
    expect(bubbles.map((b) => b.find('.body').text())).toEqual(['Ciao!', 'Ciao Luca']);
    expect(bubbles.map((b) => b.classes('mine'))).toEqual([false, true]);
    expect(wrapper.get('h2').text()).toContain('Luca Verdi');
    expect(wrapper.find('[role="log"]').exists()).toBe(true);
    expect(markConversationRead).toHaveBeenCalledWith(C);
    wrapper.unmount();
  });

  it('Invio manda il messaggio, lo aggiunge e svuota il campo; Maiusc+Invio va a capo', async () => {
    vi.mocked(sendMessage).mockResolvedValue(message('m3', 'me', 'Ci sei domani?'));
    const wrapper = mountThread();
    await flushPromises();
    const field = wrapper.get('textarea');

    await field.setValue('Ci sei domani?');
    await field.trigger('keydown', { key: 'Enter', shiftKey: true });
    expect(sendMessage).not.toHaveBeenCalled();

    await field.trigger('keydown', { key: 'Enter' });
    await flushPromises();
    expect(sendMessage).toHaveBeenCalledWith(C, 'Ci sei domani?');
    expect(wrapper.findAll('.bubble .body').at(-1)?.text()).toBe('Ci sei domani?');
    expect((field.element as HTMLTextAreaElement).value).toBe('');
    wrapper.unmount();
  });

  it('un messaggio in tempo reale di questa chat si aggiunge una volta sola', async () => {
    const wrapper = mountThread();
    await flushPromises();
    const chat = useChatStore();
    chat.emit(message('m9', 'other', 'Sì!'));
    chat.emit(message('m9', 'other', 'Sì!'));
    chat.emit({ ...message('x', 'other', 'altra chat'), conversationId: 'c2' });
    await flushPromises();
    expect(wrapper.findAll('.bubble .body').map((b) => b.text())).toEqual(['Ciao!', 'Ciao Luca', 'Sì!']);
    expect(markConversationRead).toHaveBeenCalledTimes(2);
    wrapper.unmount();
  });

  it('con una persona sospesa: avviso al posto del campo', async () => {
    vi.mocked(getConversation).mockResolvedValue(conversation({ canWrite: false }));
    const wrapper = mountThread();
    await flushPromises();
    expect(wrapper.find('textarea').exists()).toBe(false);
    expect(wrapper.text()).toContain('Non puoi più scrivere a questa persona');
    wrapper.unmount();
  });
});
