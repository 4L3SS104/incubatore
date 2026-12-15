/**
 * Seed: admin iniziale + dati demo. Idempotente (upsert), si può rilanciare.
 * Credenziali demo: vedi README (sezione "Account demo").
 */
import { PrismaClient, UserRole } from '@prisma/client';
import argon2 from 'argon2';
import { seedDemo } from './seed-demo.js';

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

  // ─── Dati demo con foto (persone, progetti, ruoli, prove, richieste): vedi seed-demo.ts ───
  await seedDemo(prisma, DEMO_PASSWORD);
  console.log('Dati demo caricati (password demo nel README).');
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
