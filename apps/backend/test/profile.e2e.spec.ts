import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { IS_PUBLIC_KEY } from '../src/auth/decorators/public.decorator.js';
import { ROLES_KEY } from '../src/auth/decorators/roles.decorator.js';
import { MySkillsService } from '../src/profile/my-skills.service.js';
import { MeController, ProfileMediaController, UsersController } from '../src/profile/profile.controller.js';
import { ProfileService } from '../src/profile/profile.service.js';
import { setupApp } from '../src/setup.js';
import { signedImageUrl } from '../src/storage/signed-url.js';

/** Rotte di RF-06/07 con i service finti: percorsi, validazione dei DTO, ruoli dichiarati, rotte pubbliche. */
describe('API profilo e disponibilità (RF-06, RF-07)', () => {
  let app: INestApplication;
  const user = { id: '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
  const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
  const profiles = {
    profile: vi.fn(),
    projects: vi.fn(),
    proposals: vi.fn(),
    avatar: vi.fn(),
    update: vi.fn(),
    setAvatar: vi.fn(),
    removeAvatar: vi.fn(),
    updateAvailability: vi.fn(),
    completeOnboarding: vi.fn(),
    skipOnboarding: vi.fn(),
  };
  const skills = {
    setSkill: vi.fn(),
    removeSkill: vi.fn(),
    addProof: vi.fn(),
    updateProof: vi.fn(),
    removeProof: vi.fn(),
    setProofImage: vi.fn(),
    removeProofImage: vi.fn(),
    proofImage: vi.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [UsersController, ProfileMediaController, MeController],
      providers: [
        { provide: ProfileService, useValue: profiles },
        { provide: MySkillsService, useValue: skills },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.use((req: Request & { user?: unknown }, _res: Response, next: NextFunction) => {
      req.user = user;
      next();
    });
    setupApp(app);
    await app.init();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    vi.clearAllMocks();
    for (const fn of [...Object.values(profiles), ...Object.values(skills)]) fn.mockResolvedValue({ id });
  });

  const http = () => request(app.getHttpServer());

  it('GET /users/:id e le schede Progetti e Proposte', async () => {
    await http().get(`/api/users/${id}`).expect(200);
    await http().get(`/api/users/${id}/projects`).expect(200);
    await http().get(`/api/users/${id}/proposals`).expect(200);
    expect(profiles.profile).toHaveBeenCalledWith(id, user);
    await http().get('/api/users/abc').expect(400);
  });

  it('PATCH /me/profile: testi ripuliti, percorso null ammesso, nome vuoto no', async () => {
    await http().patch('/api/me/profile').send({ bio: '  ciao  ', studyPathId: null }).expect(200);
    expect(profiles.update.mock.calls[0][1]).toEqual({ bio: 'ciao', studyPathId: null });
    const res = await http().patch('/api/me/profile').send({ firstName: '   ' }).expect(400);
    expect(res.body.message).toContain('NAME_REQUIRED');
  });

  it('PATCH /me/profile: anno 1–3, al massimo 5 link e solo http/https', async () => {
    const link = { label: ' GitHub ', url: 'https://github.com/x' };
    await http().patch('/api/me/profile').send({ studyYear: 2, links: [link] }).expect(200);
    expect(profiles.update.mock.calls[0][1]).toEqual({ studyYear: 2, links: [{ label: 'GitHub', url: 'https://github.com/x' }] });
    await http().patch('/api/me/profile').send({ studyYear: 4 }).expect(400);
    await http().patch('/api/me/profile').send({ links: null }).expect(400);
    await http().patch('/api/me/profile').send({ links: Array(6).fill(link) }).expect(400);
    const bad = await http().patch('/api/me/profile').send({ links: [{ label: 'X', url: 'javascript:alert(1)' }] }).expect(400);
    expect(JSON.stringify(bad.body.message)).toContain('URL_INVALID');
  });

  it('PATCH /me/availability: DA_AGGIORNARE non si sceglie, ore 1–40, data come Date', async () => {
    await http().patch('/api/me/availability').send({ availability: 'DA_AGGIORNARE', purposes: [] }).expect(400);
    const bad = await http().patch('/api/me/availability').send({ availability: 'DISPONIBILE', hoursPerWeek: 41, purposes: [] });
    expect(bad.status).toBe(400);
    expect(bad.body.message).toContain('HOURS_INVALID');
    await http()
      .patch('/api/me/availability')
      .send({ availability: 'DISPONIBILE', until: '2027-01-10T00:00:00.000Z', hoursPerWeek: 6, purposes: ['STARTUP'], contributions: ['SVILUPPO', 'DESIGN'] })
      .expect(200);
    await http().patch('/api/me/availability').send({ availability: 'DISPONIBILE', purposes: [], contributions: ['ALTRO'] }).expect(400);
    expect(profiles.updateAvailability.mock.calls[0][1].until).toBeInstanceOf(Date);
  });

  it('POST /me/skills/:id/proofs: link solo http/https', async () => {
    const res = await http().post(`/api/me/skills/${id}/proofs`).send({ title: 'Portfolio', url: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('URL_INVALID');
    await http().post(`/api/me/skills/${id}/proofs`).send({ title: 'Portfolio', url: 'https://github.com/x' }).expect(201);
  });

  it('POST /me/onboarding: competenze doppie rifiutate', async () => {
    const res = await http()
      .post('/api/me/onboarding')
      .send({ skills: [{ skillId: id, level: 'BASE' }, { skillId: id, level: 'AVANZATO' }] });
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body.message)).toContain('DUPLICATE_SKILL');
    await http().post('/api/me/onboarding/skip').expect(204);
  });

  it('competenze, prove, onboarding e disponibilità: solo Studente e Docente (non l’admin)', () => {
    const proto = MeController.prototype;
    for (const handler of [proto.availability, proto.onboarding, proto.skip, proto.setSkill, proto.addProof, proto.setProofImage]) {
      expect(Reflect.getMetadata(ROLES_KEY, handler)).toEqual(['STUDENTE', 'DOCENTE']);
    }
    // Dati e avatar anche per l'admin.
    expect(Reflect.getMetadata(ROLES_KEY, proto.update)).toBeUndefined();
  });

  it('avatar e immagini delle prove: rotte pubbliche con il tipo giusto', async () => {
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, ProfileMediaController.prototype.avatar)).toBe(true);
    expect(Reflect.getMetadata(IS_PUBLIC_KEY, ProfileMediaController.prototype.proofImage)).toBe(true);
    profiles.avatar.mockResolvedValue({ data: Buffer.from('x'), mime: 'image/png' });
    await http().get(`/api/users/${id}/avatar?v=1`).expect(403); // senza firma
    const res = await http().get(signedImageUrl(`/api/users/${id}/avatar`, 'x/1.png')).expect(200);
    expect(res.headers['content-type']).toBe('image/png');
  });
});
