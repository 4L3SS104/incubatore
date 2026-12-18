import { HttpException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { StorageService } from '../storage/storage.service.js';
import { MySkillsService } from './my-skills.service.js';
import { ProfileService } from './profile.service.js';

const ME: AuthUser = { id: 'me', email: 'giulia@studenti.itsincom.it', role: 'STUDENTE' };
const OTHER: AuthUser = { id: 'other', email: 'marco@studenti.itsincom.it', role: 'STUDENTE' };
const ADMIN: AuthUser = { id: 'admin', email: 'admin@itsincom.it', role: 'ADMIN' };

const userRow = (over: object = {}) => ({
  id: 'me',
  email: 'giulia@studenti.itsincom.it',
  firstName: 'Giulia',
  lastName: 'Bianchi',
  role: 'STUDENTE',
  status: 'ATTIVO',
  bio: 'Mi piace Vue',
  avatarPath: 'avatars/a1.png',
  profileHiddenAt: null,
  onboardingDoneAt: new Date('2026-12-01'),
  availability: 'DISPONIBILE',
  availableUntil: null,
  hoursPerWeek: 6,
  availabilityPurposes: ['SCOLASTICI'],
  contributionTypes: ['SVILUPPO'],
  studyPath: { id: 'sp1', name: 'Web Developer' },
  studyYear: 2,
  links: [{ label: 'GitHub', url: 'https://github.com/giulia' }],
  skills: [
    {
      skillId: 's-vue',
      level: 'AVANZATO',
      skill: { name: 'Vue', area: { id: 'a1', name: 'Frontend' } },
      proofs: [
        { id: 'p1', title: 'Portfolio', url: null, imagePath: null, hiddenAt: new Date() },
        { id: 'p2', title: 'Meteo', url: 'https://x.it', imagePath: 'proofs/i2.png', hiddenAt: null },
      ],
    },
    {
      skillId: 's-figma',
      level: 'BASE',
      skill: { name: 'Figma', area: { id: 'a2', name: 'Design' } },
      proofs: [{ id: 'p3', title: 'Nascosta', url: null, imagePath: null, hiddenAt: new Date() }],
    },
  ],
  ...over,
});

function setup() {
  const prisma = {
    user: {
      findUnique: vi.fn().mockResolvedValue(userRow()),
      findUniqueOrThrow: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    userSkill: { findMany: vi.fn().mockResolvedValue([]), findUnique: vi.fn(), upsert: vi.fn(), delete: vi.fn() },
    skillProof: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), delete: vi.fn() },
    skill: { count: vi.fn().mockResolvedValue(1) },
    studyPath: { count: vi.fn().mockResolvedValue(1) },
    projectMember: { count: vi.fn().mockResolvedValue(2), findMany: vi.fn().mockResolvedValue([]) },
    project: { count: vi.fn().mockResolvedValue(1), findMany: vi.fn().mockResolvedValue([]) },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation((fn: (tx: typeof prisma) => unknown) => fn(prisma));
  const storage = { save: vi.fn(), remove: vi.fn(), read: vi.fn() };
  const profiles = new ProfileService(prisma as unknown as PrismaService, storage as unknown as StorageService);
  const skills = new MySkillsService(prisma as unknown as PrismaService, storage as unknown as StorageService, profiles);
  return { prisma, storage, profiles, skills };
}

async function code(promise: Promise<unknown>): Promise<string> {
  const err = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(HttpException);
  return ((err as HttpException).getResponse() as { code: string }).code;
}

describe('ProfileService · lettura (RF-06)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('profilo di un altro: niente email, niente prove nascoste, badge "dimostrata" solo con prove visibili', async () => {
    const p = await t.profiles.profile('me', OTHER);
    expect(p.email).toBeNull();
    expect(p.isMe).toBe(false);
    const vue = p.skills.find((s) => s.name === 'Vue')!;
    expect(vue.proofs.map((x) => x.id)).toEqual(['p2']);
    expect(vue.proven).toBe(true);
    expect(vue.proofs[0].imageUrl).toContain('/api/proofs/p2/image?v=i2&exp=');
    expect(p.skills.find((s) => s.name === 'Figma')!.proven).toBe(false);
    expect(p.counts).toEqual({ skills: 2, projects: 2, proposals: 1 });
    expect(p.onboardingDoneAt).toBeNull();
    expect(p).toMatchObject({ studyYear: 2, links: [{ label: 'GitHub', url: 'https://github.com/giulia' }] });
  });

  it('il proprio profilo ha email e onboarding; l’admin vede anche le prove nascoste', async () => {
    expect((await t.profiles.profile('me', ME)).email).toBe('giulia@studenti.itsincom.it');
    const asAdmin = await t.profiles.profile('me', ADMIN);
    expect(asAdmin.skills.find((s) => s.name === 'Vue')!.proofs).toHaveLength(2);
  });

  it('profilo nascosto: gli altri non vedono bio, avatar, competenze e disponibilità', async () => {
    t.prisma.user.findUnique.mockResolvedValue(userRow({ profileHiddenAt: new Date() }));
    const p = await t.profiles.profile('me', OTHER);
    expect(p).toMatchObject({ hidden: true, bio: null, avatarUrl: null, skills: [], studyPath: null, studyYear: null, links: [], availability: 'DA_AGGIORNARE' });
    expect(p.firstName).toBe('Giulia');
    // La persona stessa lo vede intero (e può modificarlo).
    expect((await t.profiles.profile('me', ME)).bio).toBe('Mi piace Vue');
  });

  it('account in attesa o rifiutato: 404 per gli altri', async () => {
    t.prisma.user.findUnique.mockResolvedValue(userRow({ status: 'IN_ATTESA' }));
    expect(await code(t.profiles.profile('me', OTHER))).toBe('USER_NOT_FOUND');
  });

  it('disponibilità scaduta: DA_AGGIORNARE e niente data', async () => {
    t.prisma.user.findUnique.mockResolvedValue(userRow({ availableUntil: new Date('2020-01-01') }));
    const p = await t.profiles.profile('me', OTHER);
    expect(p.availability).toBe('DA_AGGIORNARE');
    expect(p.availableUntil).toBeNull();
  });
});

describe('ProfileService · onboarding e disponibilità (RF-06, RF-07)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('onboarding: competenze aggiunte, percorso salvato, onboardingDoneAt impostato', async () => {
    await t.profiles.completeOnboarding(ME, { studyPathId: 'sp1', skills: [{ skillId: 's-vue', level: 'BASE' }] });
    expect(t.prisma.userSkill.upsert.mock.calls[0][0]).toMatchObject({
      create: { userId: 'me', skillId: 's-vue', level: 'BASE' },
      update: { level: 'BASE' },
    });
    expect(t.prisma.user.update.mock.calls.at(-1)![0].data).toMatchObject({
      studyPathId: 'sp1',
      onboardingDoneAt: expect.any(Date),
    });
  });

  it('competenza non a catalogo: 400 SKILL_NOT_AVAILABLE', async () => {
    t.prisma.skill.count.mockResolvedValue(0);
    expect(await code(t.profiles.completeOnboarding(ME, { skills: [{ skillId: 'x', level: 'BASE' }] }))).toBe(
      'SKILL_NOT_AVAILABLE',
    );
  });

  it('percorso disattivato: 400 STUDY_PATH_NOT_AVAILABLE', async () => {
    t.prisma.studyPath.count.mockResolvedValue(0);
    expect(await code(t.profiles.update(ME, { studyPathId: 'old' }))).toBe('STUDY_PATH_NOT_AVAILABLE');
  });

  it('anno e link: i link nuovi sostituiscono i vecchi, nell’ordine dato; senza il campo non si toccano', async () => {
    await t.profiles.update(ME, {
      studyYear: 1,
      links: [
        { label: 'GitHub', url: 'https://github.com/g' },
        { label: 'Portfolio', url: 'https://g.dev' },
      ],
    });
    expect(t.prisma.user.update.mock.calls[0][0].data).toEqual({
      studyYear: 1,
      links: {
        deleteMany: {},
        create: [
          { label: 'GitHub', url: 'https://github.com/g', position: 0 },
          { label: 'Portfolio', url: 'https://g.dev', position: 1 },
        ],
      },
    });
    await t.profiles.update(ME, { bio: 'x' });
    expect(t.prisma.user.update.mock.calls[1][0].data).toEqual({ bio: 'x' });
  });

  it('salta: imposta onboardingDoneAt solo se era vuoto', async () => {
    await t.profiles.skipOnboarding(ME);
    expect(t.prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 'me', onboardingDoneAt: null },
      data: { onboardingDoneAt: expect.any(Date) },
    });
  });

  it('"fino al" nel passato: 400 UNTIL_IN_PAST; oltre un anno: UNTIL_TOO_FAR', async () => {
    const dto = { availability: 'DISPONIBILE' as const, purposes: [] };
    expect(await code(t.profiles.updateAvailability(ME, { ...dto, until: new Date(Date.now() - 1000) }))).toBe('UNTIL_IN_PAST');
    expect(await code(t.profiles.updateAvailability(ME, { ...dto, until: new Date(Date.now() + 400 * 86400_000) }))).toBe(
      'UNTIL_TOO_FAR',
    );
  });

  it('disponibilità valida: salvata', async () => {
    const until = new Date(Date.now() + 7 * 86400_000);
    await t.profiles.updateAvailability(ME, { availability: 'POCO_DISPONIBILE', until, hoursPerWeek: 4, purposes: ['STARTUP'], contributions: ['DESIGN'] });
    expect(t.prisma.user.update.mock.calls[0][0]).toEqual({
      where: { id: 'me' },
      data: { availability: 'POCO_DISPONIBILE', availableUntil: until, hoursPerWeek: 4, availabilityPurposes: ['STARTUP'], contributionTypes: ['DESIGN'] },
    });
  });
});

describe('MySkillsService · competenze e prove (RF-06)', () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it('massimo 3 prove per competenza: 409 TOO_MANY_PROOFS', async () => {
    t.prisma.userSkill.findUnique.mockResolvedValue({ id: 'us1', _count: { proofs: 3 } });
    expect(await code(t.skills.addProof(ME, 's-vue', { title: 'Quarta' }))).toBe('TOO_MANY_PROOFS');
    expect(t.prisma.skillProof.create).not.toHaveBeenCalled();
  });

  it('prova su una competenza che non ho: 404', async () => {
    t.prisma.userSkill.findUnique.mockResolvedValue(null);
    expect(await code(t.skills.addProof(ME, 's-x', { title: 'X' }))).toBe('SKILL_NOT_IN_PROFILE');
  });

  it('nuova competenza non a catalogo: 400; cambio livello di una già mia: nessun controllo sul catalogo', async () => {
    t.prisma.userSkill.findUnique.mockResolvedValue(null);
    t.prisma.skill.count.mockResolvedValue(0);
    expect(await code(t.skills.setSkill(ME, 's-x', { level: 'BASE' }))).toBe('SKILL_NOT_AVAILABLE');

    t.prisma.userSkill.findUnique.mockResolvedValue({ id: 'us1' });
    await t.skills.setSkill(ME, 's-old', { level: 'AVANZATO' });
    expect(t.prisma.userSkill.upsert).toHaveBeenCalled();
  });

  it('la prova di un altro: 404 PROOF_NOT_FOUND', async () => {
    t.prisma.skillProof.findUnique.mockResolvedValue({ imagePath: null, userSkill: { userId: 'other' } });
    expect(await code(t.skills.removeProof(ME, 'p9'))).toBe('PROOF_NOT_FOUND');
  });

  it('togliere una competenza cancella anche le immagini delle prove', async () => {
    t.prisma.userSkill.findUnique.mockResolvedValue({ id: 'us1', proofs: [{ imagePath: 'proofs/a.png' }, { imagePath: null }] });
    await t.skills.removeSkill(ME, 's-vue');
    expect(t.prisma.userSkill.delete).toHaveBeenCalledWith({ where: { id: 'us1' } });
    expect(t.storage.remove).toHaveBeenCalledWith('proofs/a.png');
  });

  it('immagine di una prova nascosta: 404', async () => {
    t.prisma.skillProof.findUnique.mockResolvedValue({
      imagePath: 'proofs/a.png',
      hiddenAt: new Date(),
      userSkill: { user: { profileHiddenAt: null } },
    });
    expect(await code(t.skills.proofImage('p1'))).toBe('PROOF_NOT_FOUND');
  });
});
