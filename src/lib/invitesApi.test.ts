import { afterEach, describe, expect, it, vi } from 'vitest';
import { invitesApi } from './api';

describe('invitesApi.preview', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('entrega o convite que a API devolve dentro de "invite"', async () => {
    const invite = { id: 'i1', inviteeEmail: 'a@example.com', expiresAt: '2027-01-01', campaign: { name: 'Farol' }, inviter: { name: 'Mestre' } };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ invite }), { status: 200, headers: { 'content-type': 'application/json' } })));
    await expect(invitesApi.preview('token')).resolves.toEqual(invite);
  });
});
