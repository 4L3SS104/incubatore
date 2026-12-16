import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMessage } from '@/api/chat';
import { useAuthStore } from './auth';
import { useChatStore } from './chat';

const handlers = new Map<string, (payload: unknown) => void>();
const socket = { on: vi.fn((event: string, fn: (p: unknown) => void) => handlers.set(event, fn)), disconnect: vi.fn() };
const io = vi.fn((..._args: unknown[]) => socket);
vi.mock('socket.io-client', () => ({ io: (...args: unknown[]) => io(...args) }));
vi.mock('@/api/chat', () => ({ getChatUnreadCount: vi.fn().mockResolvedValue({ unreadCount: 2 }) }));

const message = (senderId: string): ChatMessage => ({
  id: 'm1',
  conversationId: 'c1',
  senderId,
  body: 'ciao',
  status: 'VISIBILE',
  createdAt: '2026-12-16T10:00:00.000Z',
});

describe('store chat: contatore e tempo reale', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    handlers.clear();
    vi.clearAllMocks();
    const auth = useAuthStore();
    auth.accessToken = 'tok';
    auth.user = { id: 'me', role: 'STUDENTE' } as never;
  });

  it('al login si collega al WebSocket /chat con il token e carica il contatore', async () => {
    const chat = useChatStore();
    await chat.start();
    expect(io).toHaveBeenCalledWith('/chat', expect.objectContaining({ auth: expect.any(Function) }));
    const auth = io.mock.calls[0][1] as { auth: (cb: (data: unknown) => void) => void };
    const cb = vi.fn();
    auth.auth(cb);
    expect(cb).toHaveBeenCalledWith({ token: 'tok' });
    expect(chat.unreadCount).toBe(2);
  });

  it('un messaggio nuovo arriva a chi ascolta; se è di un altro si aggiorna il contatore', async () => {
    const { getChatUnreadCount } = await import('@/api/chat');
    const chat = useChatStore();
    await chat.start();
    const listener = vi.fn();
    const off = chat.onMessage(listener);
    vi.mocked(getChatUnreadCount).mockClear();

    handlers.get('message:new')!(message('other'));
    expect(listener).toHaveBeenCalledWith(message('other'));
    expect(getChatUnreadCount).toHaveBeenCalledTimes(1);

    handlers.get('message:new')!(message('me'));
    expect(getChatUnreadCount).toHaveBeenCalledTimes(1);

    off();
    handlers.get('message:new')!(message('other'));
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("l'admin non usa la chat: nessuna connessione", async () => {
    useAuthStore().user = { id: 'a', role: 'ADMIN' } as never;
    await useChatStore().start();
    expect(io).not.toHaveBeenCalled();
  });

  it('al logout si scollega e azzera il contatore', async () => {
    const chat = useChatStore();
    await chat.start();
    chat.stop();
    expect(socket.disconnect).toHaveBeenCalled();
    expect(chat.unreadCount).toBe(0);
  });
});
