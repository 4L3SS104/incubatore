import { type APIRequestContext, expect, test } from '@playwright/test';

/**
 * Percorso E2E obbligatorio:
 * registrazione → approvazione → crea progetto → candidatura → accettazione.
 * Usa l'admin e gli utenti del seed (vedi README).
 */

const ADMIN = { email: 'admin@itsincom.it', password: process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!' };
const OWNER = { email: 'docente@itsincom.it', password: process.env.SEED_DEMO_PASSWORD ?? 'Demo123!' };
// Desktop e mobile girano in parallelo: l'indice del worker evita la stessa email nello stesso millisecondo.
const stamp = `${Date.now()}${process.env.TEST_PARALLEL_INDEX ?? ''}`;
const NEW_USER = {
  firstName: 'Test',
  lastName: `E2E${stamp}`,
  email: `e2e.${stamp}@studenti.itsincom.it`,
  password: 'Prova123!',
};
const PROJECT_TITLE = `Progetto E2E ${stamp}`;

test.describe.configure({ mode: 'serial' });

test("l'app risponde e senza login mostra l'accesso", async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/accedi/);
});

test('1. un nuovo studente si registra con email del dominio ammesso e la verifica', async ({ page, request }) => {
  await page.goto('/registrati');
  await page.getByLabel('Nome', { exact: true }).fill(NEW_USER.firstName);
  await page.getByLabel('Cognome').fill(NEW_USER.lastName);
  await page.getByLabel('Email').fill(NEW_USER.email);
  await page.getByLabel('Password', { exact: true }).fill(NEW_USER.password);
  await page.getByLabel('Conferma password').fill(NEW_USER.password);
  await page.getByRole('button', { name: 'Registrati' }).click();
  await expect(page.getByText("Ti abbiamo mandato un'email di verifica")).toBeVisible();

  // L'email arriva su Mailpit: si apre il link di verifica.
  const link = await verificationLink(request, NEW_USER.email);
  await page.goto(link.pathname + link.search);
  await expect(page.getByText('in attesa di approvazione')).toBeVisible();
});

test("2. l'admin approva l'account", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto('/admin/approvazioni');
  const row = page.getByRole('row', { name: new RegExp(NEW_USER.email) });
  await row.getByRole('button', { name: 'Approva' }).click();
  await expect(row).toBeHidden();
});

test('3. un utente crea un progetto con un ruolo aperto', async ({ page }) => {
  await login(page, OWNER);
  await page.goto('/progetti/nuovo');
  await page.getByLabel('Titolo', { exact: true }).fill(PROJECT_TITLE);
  await page.getByLabel('Descrizione', { exact: true }).fill('Progetto creato dal test end-to-end.');
  // Il form parte già con un blocco ruolo.
  await page.getByLabel('Nome del ruolo').fill('Sviluppatore frontend');
  await page.getByRole('button', { name: 'Pubblica progetto' }).click();
  await expect(page).toHaveURL(/\/progetti\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: PROJECT_TITLE })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sviluppatore frontend' })).toBeVisible();

  // Il nuovo progetto è nel feed della Home (tra i più recenti).
  await page.goto('/');
  await expect(page.getByRole('article').getByRole('heading', { name: PROJECT_TITLE })).toBeVisible();
});

test('4. lo studente approvato si candida al ruolo', async ({ page }) => {
  // Al primo login si apre l'onboarding (RF-06): "Salta" porta alla Home.
  await login(page, NEW_USER);
  await expect(page).toHaveURL(/\/benvenuto/);
  await page.getByRole('button', { name: 'Salta' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('article').getByRole('link', { name: PROJECT_TITLE, exact: true }).click();
  await page.getByRole('button', { name: 'Candidati' }).click();
  await page.getByLabel('Messaggio').fill('Mi piacerebbe partecipare!');
  await page.getByRole('button', { name: 'Invia candidatura' }).click();
  await expect(page.getByText('Candidatura inviata · in attesa', { exact: true })).toBeVisible();
});

test('5. il proprietario accetta e lo studente entra nel team', async ({ page }) => {
  await login(page, OWNER);
  await page.goto('/casella?scheda=candidature');
  const item = page.getByRole('listitem').filter({ hasText: NEW_USER.lastName });
  await item.getByRole('button', { name: 'Accetta' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Accetta', exact: true }).click();
  await expect(page.getByText(`${NEW_USER.firstName} ${NEW_USER.lastName} è entrato nel team.`)).toBeVisible();

  await page.goto('/');
  await page.getByRole('article').getByRole('link', { name: PROJECT_TITLE, exact: true }).click();
  await page.getByRole('tab', { name: 'Team' }).click();
  await expect(page.getByRole('tabpanel').getByText(`${NEW_USER.firstName} ${NEW_USER.lastName}`)).toBeVisible();
});

async function login(page: import('@playwright/test').Page, user: { email: string; password: string }) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).not.toHaveURL(/\/accedi/);
}

const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025';

/** Cerca su Mailpit l'ultima email di verifica mandata a `to` e ne estrae il link. */
async function verificationLink(request: APIRequestContext, to: string): Promise<URL> {
  let found: string | undefined;
  await expect
    .poll(async () => {
      const search = await request.get(`${MAILPIT_URL}/api/v1/search`, { params: { query: `to:"${to}"` } });
      const { messages } = (await search.json()) as { messages: { ID: string }[] };
      if (!messages.length) return false;
      const message = await request.get(`${MAILPIT_URL}/api/v1/message/${messages[0].ID}`);
      const { Text } = (await message.json()) as { Text: string };
      found = /https?:\/\/\S+\/verifica-email\?token=[\w-]+/.exec(Text)?.[0];
      return Boolean(found);
    })
    .toBe(true);
  return new URL(found!);
}

