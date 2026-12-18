/**
 * Dati demo con foto, come nei wireframe del file Figma (persone, progetti, ruoli, prove, richieste).
 * Idempotente: ogni cosa si crea solo se non c'è già (per email, titolo del progetto, titolo della prova,
 * coppia ruolo-persona), quindi il seed si può rilanciare a ogni avvio del backend.
 * Le foto stanno in `prisma/seed-assets/` e si copiano nella cartella degli upload come un upload vero:
 * nel DB va solo il percorso relativo (`projects/<uuid>.jpg`, `proofs/<uuid>.jpg`).
 */
import type { Availability, AvailabilityPurpose, ContributionType, PrismaClient, ProjectStatus, SkillLevel, UserRole } from '@prisma/client';
import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = join(dirname(fileURLToPath(import.meta.url)), 'seed-assets');
const UPLOAD_DIR = resolve(process.env.UPLOAD_DIR ?? './uploads');
const DAY = 24 * 60 * 60 * 1000;
const REQUEST_TTL_DAYS = 14; // come `request-rules.ts` (RF-10/11)

type Photo = 'studenti-tavolo' | 'magazzino-lab' | 'treno' | 'serra' | 'wireframe-carta';

interface DemoPerson {
  email: string;
  firstName: string;
  lastName: string;
  role?: UserRole;
  studyPath: string;
  studyYear?: number;
  links?: { label: string; url: string }[];
  bio?: string;
  availability?: Exclude<Availability, 'DA_AGGIORNARE'>;
  /** Giorni da oggi per "disponibile fino al"; senza, nessuna scadenza. */
  untilDays?: number;
  hoursPerWeek?: number;
  purposes?: AvailabilityPurpose[];
  contributions?: ContributionType[];
  skills: [skill: string, level: SkillLevel, proofs?: { title: string; url?: string; photo?: Photo }[]][];
}

interface DemoRole {
  title: string;
  description?: string;
  seats: number;
  skills?: [skill: string, minLevel: SkillLevel | null][];
  /** Email di chi è già nel team con questo ruolo. */
  members?: string[];
}

interface DemoProject {
  title: string;
  description: string;
  owner: string;
  photo: Photo;
  status?: ProjectStatus;
  daysAgo: number;
  roles: DemoRole[];
}

// ─── Persone (le prime tre ci sono già: le usano il README e i test E2E) ───

const PEOPLE: DemoPerson[] = [
  {
    email: 'studente@studenti.itsincom.it',
    firstName: 'Giulia',
    lastName: 'Bianchi',
    studyPath: 'Web Developer',
    studyYear: 2,
    links: [{ label: 'GitHub', url: 'https://github.com/' }, { label: 'Portfolio', url: 'https://example.com/' }],
    bio: 'Frontend e un po’ di design. Mi piace trasformare un’idea in un’interfaccia che si capisce al primo colpo.',
    availability: 'DISPONIBILE',
    untilDays: 20,
    hoursPerWeek: 6,
    purposes: ['SCOLASTICI', 'STARTUP'],
    contributions: ['SVILUPPO'],
    skills: [
      ['Vue', 'AVANZATO', [{ title: 'Portfolio in Vue', url: 'https://github.com/', photo: 'wireframe-carta' }]],
      ['Figma', 'INTERMEDIO'],
      ['TypeScript', 'INTERMEDIO'],
    ],
  },
  {
    email: 'studente2@studenti.itsincom.it',
    firstName: 'Marco',
    lastName: 'Rossi',
    studyPath: 'Web Developer',
    studyYear: 1,
    links: [{ label: 'GitHub', url: 'https://github.com/' }],
    bio: 'Backend con Node e NestJS. Database, API e test sono la mia comfort zone.',
    availability: 'DISPONIBILE',
    hoursPerWeek: 8,
    purposes: ['SCOLASTICI', 'PERSONALI'],
    contributions: ['SVILUPPO'],
    skills: [
      ['NestJS', 'INTERMEDIO', [{ title: 'API prenotazioni', url: 'https://github.com/' }]],
      ['Node.js', 'AVANZATO'],
      ['PostgreSQL', 'INTERMEDIO'],
    ],
  },
  {
    email: 'docente@itsincom.it',
    firstName: 'Laura',
    lastName: 'Verdi',
    role: 'DOCENTE',
    studyPath: 'Cloud & Cybersecurity',
    bio: 'Docente di sistemi e cloud. Seguo volentieri i progetti che hanno bisogno di un server vero.',
    availability: 'POCO_DISPONIBILE',
    hoursPerWeek: 2,
    purposes: ['SCOLASTICI'],
    contributions: ['SVILUPPO', 'CONSULENZA'],
    skills: [
      ['Docker', 'AVANZATO'],
      ['PostgreSQL', 'AVANZATO'],
    ],
  },
  {
    email: 'luca.verdi@studenti.itsincom.it',
    firstName: 'Luca',
    lastName: 'Verdi',
    studyPath: 'Web Developer',
    bio: 'Mi piace il frontend e sto imparando Vue e Figma. Cerco un progetto per il portfolio.',
    availability: 'DISPONIBILE',
    untilDays: 25,
    hoursPerWeek: 8,
    purposes: ['SCOLASTICI', 'PERSONALI'],
    contributions: ['SVILUPPO'],
    skills: [
      [
        'Vue',
        'AVANZATO',
        [
          { title: 'Portfolio in Vue', url: 'https://github.com/', photo: 'wireframe-carta' },
          { title: 'Clone meteo', url: 'https://github.com/', photo: 'serra' },
        ],
      ],
      ['HTML e CSS', 'INTERMEDIO'],
      ['Figma', 'BASE'],
    ],
  },
  {
    email: 'sara.neri@itsincom.it',
    firstName: 'Sara',
    lastName: 'Neri',
    role: 'DOCENTE',
    studyPath: 'Cloud & Cybersecurity',
    bio: 'Docente di web e cloud. Porto i progetti degli studenti dalla demo alla produzione.',
    availability: 'POCO_DISPONIBILE',
    hoursPerWeek: 3,
    purposes: ['SCOLASTICI', 'STARTUP'],
    contributions: ['SVILUPPO', 'CONSULENZA'],
    skills: [
      ['Vue', 'AVANZATO', [{ title: 'Bot orari treni', photo: 'treno' }]],
      ['Docker', 'AVANZATO', [{ title: 'Deploy del laboratorio', photo: 'studenti-tavolo' }]],
    ],
  },
  {
    email: 'paolo.galli@studenti.itsincom.it',
    firstName: 'Paolo',
    lastName: 'Galli',
    studyPath: 'Web Developer',
    bio: 'Prendo il treno tutti i giorni: da qui l’idea del bot per gli orari.',
    availability: 'DISPONIBILE',
    hoursPerWeek: 4,
    purposes: ['PERSONALI'],
    contributions: ['SVILUPPO'],
    skills: [
      ['Vue', 'INTERMEDIO', [{ title: 'Inventario del lab', photo: 'magazzino-lab' }]],
      ['React', 'BASE', [{ title: 'Hackathon ITS', photo: 'studenti-tavolo' }]],
    ],
  },
  {
    email: 'chiara.conti@studenti.itsincom.it',
    firstName: 'Chiara',
    lastName: 'Conti',
    studyPath: 'UX/UI Designer',
    bio: 'UX e illustrazione. Prima di disegnare intervisto chi userà l’app.',
    availability: 'DISPONIBILE',
    untilDays: 30,
    hoursPerWeek: 10,
    purposes: ['SCOLASTICI', 'STARTUP'],
    contributions: ['DESIGN'],
    skills: [
      ['Figma', 'AVANZATO', [{ title: 'Wireframe app aule', url: 'https://www.figma.com/', photo: 'wireframe-carta' }]],
      ['UX research', 'INTERMEDIO'],
      ['Illustrazione', 'AVANZATO'],
    ],
  },
  {
    email: 'davide.romano@studenti.itsincom.it',
    firstName: 'Davide',
    lastName: 'Romano',
    studyPath: 'Digital Marketing',
    bio: 'Social, contenuti e un po’ di SEO. Organizzo lo stand ITS alla fiera.',
    availability: 'NON_DISPONIBILE',
    purposes: [],
    skills: [
      ['Social media', 'AVANZATO'],
      ['Copywriting', 'INTERMEDIO'],
      ['SEO', 'BASE'],
    ],
  },
  {
    email: 'elena.ferri@studenti.itsincom.it',
    firstName: 'Elena',
    lastName: 'Ferri',
    studyPath: 'Cloud & Cybersecurity',
    bio: 'Reti, container e sicurezza. Disponibilità da aggiornare dopo gli esami.',
    skills: [
      ['Docker', 'INTERMEDIO'],
      ['PostgreSQL', 'BASE'],
      ['Node.js', 'BASE'],
    ],
  },
  {
    email: 'matteo.greco@studenti.itsincom.it',
    firstName: 'Matteo',
    lastName: 'Greco',
    studyPath: 'Web Developer',
    bio: 'TypeScript ovunque. Nel tempo libero sensori e Raspberry Pi.',
    availability: 'DISPONIBILE',
    hoursPerWeek: 6,
    purposes: ['PERSONALI', 'STARTUP'],
    contributions: ['SVILUPPO'],
    skills: [
      ['TypeScript', 'AVANZATO', [{ title: 'Sensori della serra', photo: 'serra' }]],
      ['React', 'INTERMEDIO'],
      ['Node.js', 'INTERMEDIO'],
    ],
  },
  {
    email: 'sofia.marino@studenti.itsincom.it',
    firstName: 'Sofia',
    lastName: 'Marino',
    studyPath: 'UX/UI Designer',
    bio: 'Interfacce semplici e testi chiari.',
    availability: 'POCO_DISPONIBILE',
    hoursPerWeek: 3,
    purposes: ['SCOLASTICI'],
    contributions: ['DESIGN'],
    skills: [
      ['Figma', 'INTERMEDIO'],
      ['Copywriting', 'BASE'],
    ],
  },
];

// ─── Progetti (i primi due ci sono già: qui si aggiunge solo la foto se manca) ───

const PROJECTS: DemoProject[] = [
  {
    title: 'App aule studio',
    description: "Un'app per prenotare le aule studio della scuola e vedere quali sono libere.",
    owner: 'studente@studenti.itsincom.it',
    photo: 'studenti-tavolo',
    daysAgo: 3,
    roles: [
      { title: 'Sviluppatore backend', seats: 1, skills: [['NestJS', 'BASE']] },
      { title: 'Designer UI', seats: 1, skills: [['Figma', null]] },
    ],
  },
  {
    title: 'Laboratorio di podcast',
    description: 'Un podcast mensile sui progetti degli studenti ITS.',
    owner: 'docente@itsincom.it',
    photo: 'studenti-tavolo',
    daysAgo: 3,
    roles: [{ title: 'Social media manager', seats: 2 }],
  },
  {
    title: 'Magazzino lab',
    description: 'Gestionale del magazzino del laboratorio: prestiti di schede, sensori e cavi, con lo storico di chi ha preso cosa.',
    owner: 'sara.neri@itsincom.it',
    photo: 'magazzino-lab',
    status: 'IN_LAVORAZIONE',
    daysAgo: 12,
    roles: [
      {
        title: 'Sviluppatore backend',
        description: 'API dei prestiti e database.',
        seats: 2,
        skills: [
          ['NestJS', 'INTERMEDIO'],
          ['PostgreSQL', 'BASE'],
        ],
        members: ['studente2@studenti.itsincom.it'],
      },
    ],
  },
  {
    title: 'Bot orari treni',
    description: 'Un bot che avvisa dei ritardi dei treni per chi viene a scuola da fuori città, con le linee preferite di ognuno.',
    owner: 'paolo.galli@studenti.itsincom.it',
    photo: 'treno',
    daysAgo: 6,
    roles: [
      { title: 'Sviluppatore Node.js', description: 'Integrazione con gli orari e notifiche.', seats: 1, skills: [['Node.js', 'INTERMEDIO']] },
      { title: 'Designer conversazionale', description: 'Come parla il bot.', seats: 1, skills: [['UX research', 'BASE']] },
      { title: 'Tester', description: 'Provare il bot sulle proprie linee.', seats: 2 },
    ],
  },
  {
    title: 'Sito fiera ITS',
    description: 'Il sito per la fiera di orientamento: percorsi, progetti degli studenti e prenotazione delle visite.',
    owner: 'davide.romano@studenti.itsincom.it',
    photo: 'studenti-tavolo',
    daysAgo: 4,
    roles: [
      {
        title: 'Programmatore Vue',
        seats: 2,
        skills: [
          ['Vue', 'INTERMEDIO'],
          ['TypeScript', 'BASE'],
        ],
        members: ['luca.verdi@studenti.itsincom.it'],
      },
      { title: 'Copywriter', seats: 1, skills: [['Copywriting', 'BASE']], members: ['sofia.marino@studenti.itsincom.it'] },
    ],
  },
  {
    title: 'Dashboard IoT serra',
    description: 'Una dashboard per la serra della scuola: temperatura, umidità e annaffiatura, con gli avvisi quando qualcosa non va.',
    owner: 'matteo.greco@studenti.itsincom.it',
    photo: 'serra',
    daysAgo: 2,
    roles: [
      { title: 'Sviluppatore frontend', description: 'Grafici in tempo reale.', seats: 1, skills: [['React', 'INTERMEDIO']] },
      { title: 'DevOps', description: 'Container e deploy sul Raspberry.', seats: 1, skills: [['Docker', 'INTERMEDIO']] },
    ],
  },
  {
    title: 'Quiz ripasso esami',
    description: 'Quiz a tempo per ripassare prima degli esami, con le domande scritte dai docenti.',
    owner: 'chiara.conti@studenti.itsincom.it',
    photo: 'wireframe-carta',
    status: 'CONCLUSO',
    daysAgo: 40,
    roles: [{ title: 'Sviluppatrice frontend', seats: 1, skills: [['Vue', 'BASE']], members: ['studente@studenti.itsincom.it'] }],
  },
];

// ─── Richieste in attesa: così Casella e "Le mie richieste" non sono vuote ───

const APPLICATIONS: { project: string; role: string; from: string; message: string; daysAgo: number }[] = [
  {
    project: 'Dashboard IoT serra',
    role: 'Sviluppatore frontend',
    from: 'luca.verdi@studenti.itsincom.it',
    message: 'Ho fatto un clone meteo con i grafici: mi piacerebbe provare con i dati veri della serra.',
    daysAgo: 1,
  },
  {
    project: 'Sito fiera ITS',
    role: 'Programmatore Vue',
    from: 'studente@studenti.itsincom.it',
    message: 'Uso Vue da due anni e ho tempo il pomeriggio: posso curare le pagine dei percorsi.',
    daysAgo: 2,
  },
  {
    project: 'App aule studio',
    role: 'Designer UI',
    from: 'chiara.conti@studenti.itsincom.it',
    message: 'Ho già fatto dei wireframe per un’app simile, te li mostro volentieri.',
    daysAgo: 1,
  },
];

const INVITATIONS: { project: string; role: string; from: string; to: string; message: string; daysAgo: number }[] = [
  {
    project: 'Bot orari treni',
    role: 'Designer conversazionale',
    from: 'paolo.galli@studenti.itsincom.it',
    to: 'studente@studenti.itsincom.it',
    message: 'Ho visto il tuo portfolio: ci aiuti a decidere come parla il bot?',
    daysAgo: 1,
  },
  {
    project: 'App aule studio',
    role: 'Sviluppatore backend',
    from: 'studente@studenti.itsincom.it',
    to: 'studente2@studenti.itsincom.it',
    message: 'Ci serve qualcuno per le API delle prenotazioni: ti va?',
    daysAgo: 2,
  },
];

// ─── Funzioni di appoggio ───

const fullName = (u: { firstName: string; lastName: string }) => `${u.firstName} ${u.lastName}`;
const ago = (days: number) => new Date(Date.now() - days * DAY);

async function exists(path: string) {
  return access(path).then(
    () => true,
    () => false,
  );
}

/** Copia una foto demo negli upload, come `StorageService.save`: nome UUID, nel DB il percorso relativo. */
async function savePhoto(folder: string, photo: Photo): Promise<string> {
  const relative = `${folder}/${randomUUID()}.jpg`;
  const absolute = join(UPLOAD_DIR, relative);
  await mkdir(dirname(absolute), { recursive: true });
  await writeFile(absolute, await readFile(join(ASSETS, `${photo}.jpg`)));
  return relative;
}

/** Il percorso c'è nel DB ma il file no (volume degli upload nuovo): va ricopiato. */
async function missingFile(relative: string | null) {
  return !relative || !(await exists(join(UPLOAD_DIR, relative)));
}

export async function seedDemo(prisma: PrismaClient, password: string) {
  const passwordHash = await argon2.hash(password);
  const studyPaths = new Map((await prisma.studyPath.findMany()).map((p) => [p.name, p.id]));
  const skills = new Map((await prisma.skill.findMany()).map((s) => [s.name, s.id]));
  const skillId = (name: string) => {
    const id = skills.get(name);
    if (!id) throw new Error(`Competenza demo non nel catalogo: ${name}`);
    return id;
  };

  // Persone: i dati del profilo si scrivono solo alla creazione (le modifiche fatte durante la demo restano).
  const users = new Map<string, { id: string; firstName: string; lastName: string }>();
  for (const p of PEOPLE) {
    // Campi arrivati dopo: si completano anche sugli account demo già creati, se sono tutti vuoti.
    const extras = {
      studyYear: p.studyYear ?? null,
      contributionTypes: p.contributions ?? [],
      links: { create: (p.links ?? []).map((l, position) => ({ ...l, position })) },
    };
    const profile = {
      studyPathId: studyPaths.get(p.studyPath) ?? null,
      bio: p.bio ?? null,
      ...extras,
      availability: (p.availability ?? 'DA_AGGIORNARE') as Availability,
      availableUntil: p.untilDays ? new Date(Date.now() + p.untilDays * DAY) : null,
      hoursPerWeek: p.hoursPerWeek ?? null,
      availabilityPurposes: p.purposes ?? [],
    };
    const existing = await prisma.user.findUnique({
      where: { email: p.email },
      select: { id: true, bio: true, studyYear: true, contributionTypes: true, _count: { select: { links: true } } },
    });
    const noExtras = existing?.studyYear === null && existing._count.links === 0 && existing.contributionTypes.length === 0;
    const user = existing
      ? await prisma.user.update({
          where: { email: p.email },
          // Account demo creati dal seed di prima (senza bio): si completano una volta sola.
          data: existing.bio === null ? profile : noExtras ? extras : {},
          select: { id: true, firstName: true, lastName: true },
        })
      : await prisma.user.create({
          data: {
            email: p.email,
            passwordHash,
            firstName: p.firstName,
            lastName: p.lastName,
            role: p.role ?? 'STUDENTE',
            status: 'ATTIVO',
            emailVerifiedAt: new Date(),
            onboardingDoneAt: new Date(),
            ...profile,
          },
          select: { id: true, firstName: true, lastName: true },
        });
    users.set(p.email, user);

    for (const [name, level, proofs = []] of p.skills) {
      const userSkill = await prisma.userSkill.upsert({
        where: { userId_skillId: { userId: user.id, skillId: skillId(name) } },
        update: {},
        create: { userId: user.id, skillId: skillId(name), level },
      });
      for (const proof of proofs) {
        const found = await prisma.skillProof.findFirst({ where: { userSkillId: userSkill.id, title: proof.title } });
        if (!found) {
          await prisma.skillProof.create({
            data: {
              userSkillId: userSkill.id,
              title: proof.title,
              url: proof.url ?? null,
              imagePath: proof.photo ? await savePhoto('proofs', proof.photo) : null,
            },
          });
        } else if (proof.photo && (await missingFile(found.imagePath))) {
          await prisma.skillProof.update({ where: { id: found.id }, data: { imagePath: await savePhoto('proofs', proof.photo) } });
        }
      }
    }
  }
  const user = (email: string) => {
    const u = users.get(email);
    if (!u) throw new Error(`Persona demo mancante: ${email}`);
    return u;
  };

  // Progetti con ruoli, team e storico degli ingressi.
  for (const p of PROJECTS) {
    const owner = user(p.owner);
    let project = await prisma.project.findFirst({ where: { title: p.title, deletedAt: null } });
    if (!project) {
      const status = p.status ?? 'APERTO';
      const createdAt = ago(p.daysAgo);
      project = await prisma.project.create({
        data: {
          title: p.title,
          description: p.description,
          ownerId: owner.id,
          status,
          createdAt,
          concludedAt: status === 'CONCLUSO' ? ago(Math.max(p.daysAgo - 10, 1)) : null,
          members: { create: { userId: owner.id, joinedAt: createdAt } },
        },
      });
      for (const r of p.roles) {
        const members = r.members ?? [];
        // Un ruolo pieno, o di un progetto concluso, è chiuso (RF-09).
        const closed = status === 'CONCLUSO' || members.length >= r.seats;
        const role = await prisma.projectRole.create({
          data: {
            projectId: project.id,
            title: r.title,
            description: r.description ?? null,
            seats: r.seats,
            status: closed ? 'CHIUSO' : 'APERTO',
            createdAt,
            skills: { create: (r.skills ?? []).map(([name, minLevel]) => ({ skillId: skillId(name), minLevel })) },
          },
        });
        for (const email of members) {
          const member = user(email);
          const joinedAt = ago(Math.max(p.daysAgo - 1, 0));
          await prisma.projectMember.create({ data: { projectId: project.id, userId: member.id, roleId: role.id, joinedAt } });
          await prisma.projectLog.create({
            data: { projectId: project.id, action: 'INGRESSO', actorId: owner.id, targetUserId: member.id, roleId: role.id, createdAt: joinedAt },
          });
        }
      }
    }
    if (await missingFile(project.imagePath)) {
      await prisma.project.update({ where: { id: project.id }, data: { imagePath: await savePhoto('projects', p.photo) } });
    }
  }

  const roleOf = async (projectTitle: string, roleTitle: string) =>
    prisma.projectRole.findFirstOrThrow({
      where: { title: roleTitle, project: { title: projectTitle, deletedAt: null } },
      select: { id: true, title: true, project: { select: { id: true, title: true, ownerId: true } } },
    });
  const rolePayload = (role: Awaited<ReturnType<typeof roleOf>>) => ({
    projectId: role.project.id,
    projectTitle: role.project.title,
    roleId: role.id,
    roleTitle: role.title,
  });

  // Candidature e inviti in attesa, con la notifica a chi li riceve (stesso payload dei service di RF-10/11).
  for (const a of APPLICATIONS) {
    const role = await roleOf(a.project, a.role);
    const applicant = user(a.from);
    if (await prisma.application.findFirst({ where: { roleId: role.id, applicantId: applicant.id } })) continue;
    const createdAt = ago(a.daysAgo);
    const application = await prisma.application.create({
      data: {
        roleId: role.id,
        applicantId: applicant.id,
        message: a.message,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + REQUEST_TTL_DAYS * DAY),
      },
    });
    await prisma.notification.create({
      data: {
        recipientId: role.project.ownerId,
        type: 'CANDIDATURA_RICEVUTA',
        createdAt,
        payload: { applicationId: application.id, ...rolePayload(role), actorId: applicant.id, actorName: fullName(applicant) },
      },
    });
  }
  for (const i of INVITATIONS) {
    const role = await roleOf(i.project, i.role);
    const inviter = user(i.from);
    const invitee = user(i.to);
    if (await prisma.invitation.findFirst({ where: { roleId: role.id, inviteeId: invitee.id } })) continue;
    const createdAt = ago(i.daysAgo);
    const invitation = await prisma.invitation.create({
      data: {
        roleId: role.id,
        inviterId: inviter.id,
        inviteeId: invitee.id,
        message: i.message,
        createdAt,
        expiresAt: new Date(createdAt.getTime() + REQUEST_TTL_DAYS * DAY),
      },
    });
    await prisma.notification.create({
      data: {
        recipientId: invitee.id,
        type: 'INVITO_RICEVUTO',
        createdAt,
        payload: { invitationId: invitation.id, ...rolePayload(role), actorId: inviter.id, actorName: fullName(inviter) },
      },
    });
  }
}
