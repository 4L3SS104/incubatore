import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './client';
import { getTeam, leaveProject, memberErrorKey, removeMember, transferOwnership } from './members';

vi.mock('./client', async (importOriginal) => ({ ...(await importOriginal<typeof import('./client')>()), api: vi.fn() }));

const P = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
const U = '2d8e3f65-bf4a-4cad-98e3-4b6a0f1c3d5e';

describe('gestione membri, client API (RF-12)', () => {
  beforeEach(() => vi.mocked(api).mockReset());

  it('rotte e corpi delle richieste, con il motivo', async () => {
    vi.mocked(api).mockResolvedValue(undefined);
    await getTeam(P);
    await removeMember(P, U, 'Non partecipa più');
    await leaveProject(P, 'Troppi esami');
    await transferOwnership(P, U, 'Cambio progetto');
    const calls = vi.mocked(api).mock.calls.map(([url, init]) => [url, init?.method ?? 'GET', init?.body ?? null]);
    expect(calls).toEqual([
      [`/projects/${P}/members`, 'GET', null],
      [`/projects/${P}/members/${U}`, 'DELETE', JSON.stringify({ reason: 'Non partecipa più' })],
      [`/projects/${P}/leave`, 'POST', JSON.stringify({ reason: 'Troppi esami' })],
      [`/projects/${P}/transfer-ownership`, 'POST', JSON.stringify({ userId: U, reason: 'Cambio progetto' })],
    ]);
  });

  it('errori noti con il loro testo, gli altri generici', () => {
    expect(memberErrorKey(new ApiError(409, { code: 'CANNOT_REMOVE_OWNER' }))).toBe('members.errors.CANNOT_REMOVE_OWNER');
    expect(memberErrorKey(new ApiError(409, { code: 'ALREADY_OWNER' }))).toBe('members.errors.ALREADY_OWNER');
    expect(memberErrorKey(new ApiError(404, { code: 'MEMBER_NOT_FOUND' }))).toBe('members.errors.MEMBER_NOT_FOUND');
    expect(memberErrorKey(new ApiError(409, { code: 'PROJECT_CONCLUDED' }))).toBe('members.errors.PROJECT_CONCLUDED');
    expect(memberErrorKey(new ApiError(400, { message: ['REASON_REQUIRED'] }))).toBe('members.errors.REASON_REQUIRED');
    expect(memberErrorKey(new ApiError(500, {}))).toBe('members.errors.generic');
    expect(memberErrorKey(new Error('rete'))).toBe('members.errors.generic');
  });
});
