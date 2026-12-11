/**
 * Seed: admin iniziale + dati demo. Idempotente (upsert), si può rilanciare.
 * Credenziali demo: vedi README (sezione "Account demo").
 */
import { PrismaClient, SkillLevel, UserRole } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? 'admin@itsincom.it';
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'Demo123!';
const WITH_DEMO = process.env.SEED_DEMO !== 'false';

const DOMAINS = ['itsincom.it', 'studenti.itsincom.it'];
const STUDY_PATHS = ['Web Developer', 'Digital Marketing', 'UX/UI Designer', 'Cloud & Cybersecurity'];
const CATALOG: Record<string, string[]> = {
  Frontend: ['Vue', 'React', 'HTML e CSS', 'TypeScript'],
  Backend: ['Node.js', 'NestJS', 'PostgreSQL', 'Docker'],
  Design: ['Figma', 'UX research', 'Illustrazione'],
  Marketing: ['Social media', 'Copywriting', 'SEO'],
};

async function upsertUser(email: string, firstName: string, lastName: string, role: UserRole, password: string) {
  const passwordHash = await argon2.hash(password);
  return prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      email,
      passwordHash,
      firstName,
      lastName,
      role,
      status: 'ATTIVO',
      emailVerifiedAt: new Date(),
      onboardingDoneAt: role === 'ADMIN' ? null : new Date(),
    },
  });
}

async function main() {
  // ─── Sempre: domini, cataloghi, admin iniziale ───
  for (const domain of DOMAINS) {
    await prisma.allowedEmailDomain.upsert({ where: { domain }, update: {}, create: { domain } });
  }
  for (const name of STUDY_PATHS) {
    await prisma.studyPath.upsert({ where: { name }, update: {}, create: { name } });
  }
  for (const [areaName, skills] of Object.entries(CATALOG)) {
    const area = await prisma.skillArea.upsert({ where: { name: areaName }, update: {}, create: { name: areaName } });
    for (const name of skills) {
      await prisma.skill.upsert({ where: { name }, update: {}, create: { name, areaId: area.id } });
    }
  }
  await upsertUser(ADMIN_EMAIL, 'Segreteria', 'Nido', 'ADMIN', ADMIN_PASSWORD);
  console.log(`Admin iniziale: ${ADMIN_EMAIL}`);

  if (!WITH_DEMO) return;

  // ─── Dati demo ───
  const webDev = await prisma.studyPath.findUniqueOrThrow({ where: { name: 'Web Developer' } });
  const skill = (name: string) => prisma.skill.findUniqueOrThrow({ where: { name } });

  const giulia = await upsertUser('studente@studenti.itsincom.it', 'Giulia', 'Bianchi', 'STUDENTE', DEMO_PASSWORD);
  const marco = await upsertUser('studente2@studenti.itsincom.it', 'Marco', 'Rossi', 'STUDENTE', DEMO_PASSWORD);
  const docente = await upsertUser('docente@itsincom.it', 'Laura', 'Verdi', 'DOCENTE', DEMO_PASSWORD);
  await prisma.user.updateMany({
    where: { id: { in: [giulia.id, marco.id] } },
    data: { studyPathId: webDev.id, availability: 'DISPONIBILE' },
  });

  const vue = await skill('Vue');
  const nest = await skill('NestJS');
  const figma = await skill('Figma');
  const userSkills: [string, string, SkillLevel][] = [
    [giulia.id, vue.id, 'AVANZATO'],
    [giulia.id, figma.id, 'INTERMEDIO'],
    [marco.id, nest.id, 'INTERMEDIO'],
  ];
  for (const [userId, skillId, level] of userSkills) {
    await prisma.userSkill.upsert({
      where: { userId_skillId: { userId, skillId } },
      update: {},
      create: { userId, skillId, level },
    });
  }

  const existing = await prisma.project.findFirst({ where: { title: 'App aule studio' } });
  if (!existing) {
    await prisma.project.create({
      data: {
        title: 'App aule studio',
        description: "Un'app per prenotare le aule studio della scuola e vedere quali sono libere.",
        ownerId: giulia.id,
        members: { create: { userId: giulia.id } },
        roles: {
          create: [
            { title: 'Sviluppatore backend', seats: 1, skills: { create: { skillId: nest.id, minLevel: 'BASE' } } },
            { title: 'Designer UI', seats: 1, skills: { create: { skillId: figma.id } } },
          ],
        },
      },
    });
    await prisma.project.create({
      data: {
        title: 'Laboratorio di podcast',
        description: 'Un podcast mensile sui progetti degli studenti ITS.',
        ownerId: docente.id,
        members: { create: { userId: docente.id } },
        roles: { create: [{ title: 'Social media manager', seats: 2 }] },
      },
    });
  }
  console.log('Dati demo caricati (password demo nel README).');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
