import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getChatUnreadCount,
  getConversation,
  getMessages,
  listConversations,
  markConversationRead,
  openConversation,
  sendMessage,
} from './chat';
import { api } from './client';

vi.mock('./client', () => ({ api: vi.fn() }));

const ID = '2d8e3f65-bf40-4cad-98e3-4b6a0f1c3d5e';
const USER = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';

describe('chat, client API', () => {
  beforeEach(() => vi.mocked(api).mockReset());

  it('lista, dettaglio e contatore', () => {
    void listConversations();
    void getConversation(ID);
    void getChatUnreadCount();
    expect(vi.mocked(api).mock.calls.map((c) => c[0])).toEqual([
      '/conversations',
      `/conversations/${ID}`,
      '/conversations/unread-count',
    ]);
  });

  it('apre la chat con una persona', () => {
    void openConversation(USER);
    expect(api).toHaveBeenCalledWith('/conversations', { method: 'POST', body: JSON.stringify({ userId: USER }) });
  });

  it('messaggi: senza cursore gli ultimi, con il cursore i precedenti', () => {
    void getMessages(ID);
    void getMessages(ID, 'abc=');
    expect(vi.mocked(api).mock.calls.map((c) => c[0])).toEqual([
      `/conversations/${ID}/messages`,
      `/conversations/${ID}/messages?cursor=abc%3D`,
    ]);
  });

  it('invia e segna come letta', () => {
    void sendMessage(ID, 'ciao');
    void markConversationRead(ID);
    expect(api).toHaveBeenCalledWith(`/conversations/${ID}/messages`, { method: 'POST', body: JSON.stringify({ body: 'ciao' }) });
    expect(api).toHaveBeenCalledWith(`/conversations/${ID}/read`, { method: 'POST', body: '{}' });
  });
});
