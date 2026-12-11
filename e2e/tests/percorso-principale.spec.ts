import { expect, test } from '@playwright/test';

/**
 * Percorso E2E obbligatorio:
 * registrazione → approvazione → crea progetto → candidatura → accettazione.
 * Usa l'admin e gli utenti del seed (vedi README). I passi sono scheletri:
 * togliete `test.fixme` man mano che le pagine esistono.
 */

const ADMIN = { email: 'admin@itsincom.it', password: process.env.SEED_ADMIN_PASSWORD ?? 'Admin123!' };
const OWNER = { email: 'docente@itsincom.it', password: process.env.SEED_DEMO_PASSWORD ?? 'Demo123!' };
const stamp = Date.now();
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

test.fixme('1. un nuovo studente si registra con email del dominio ammesso', async ({ page }) => {
  await page.goto('/registrati');
  await page.getByLabel('Nome').fill(NEW_USER.firstName);
  await page.getByLabel('Cognome').fill(NEW_USER.lastName);
  await page.getByLabel('Email').fill(NEW_USER.email);
  await page.getByLabel('Password', { exact: true }).fill(NEW_USER.password);
  await page.getByRole('button', { name: 'Registrati' }).click();
  await expect(page.getByText('in attesa di approvazione')).toBeVisible();
});

test.fixme("2. l'admin approva l'account", async ({ page }) => {
  await login(page, ADMIN);
  await page.goto('/admin/approvazioni');
  const row = page.getByRole('row', { name: new RegExp(NEW_USER.email) });
  await row.getByRole('button', { name: 'Approva' }).click();
  await expect(row).toBeHidden();
});

test.fixme('3. un utente crea un progetto con un ruolo aperto', async ({ page }) => {
  await login(page, OWNER);
  await page.goto('/progetti/nuovo');
  await page.getByLabel('Titolo').fill(PROJECT_TITLE);
  await page.getByLabel('Descrizione').fill('Progetto creato dal test end-to-end.');
  await page.getByRole('button', { name: 'Aggiungi ruolo' }).click();
  await page.getByLabel('Nome del ruolo').fill('Sviluppatore frontend');
  await page.getByRole('button', { name: 'Pubblica' }).click();
  await expect(page.getByRole('heading', { name: PROJECT_TITLE })).toBeVisible();
});

test.fixme('4. lo studente approvato si candida al ruolo', async ({ page }) => {
  await login(page, NEW_USER);
  await page.goto('/');
  await page.getByRole('link', { name: PROJECT_TITLE }).click();
  await page.getByRole('button', { name: 'Candidati' }).click();
  await page.getByLabel('Messaggio').fill('Mi piacerebbe partecipare!');
  await page.getByRole('button', { name: 'Invia candidatura' }).click();
  await expect(page.getByText('Candidatura inviata')).toBeVisible();
});

test.fixme('5. il proprietario accetta e lo studente entra nel team', async ({ page }) => {
  await login(page, OWNER);
  await page.goto('/casella?scheda=candidature');
  const item = page.getByRole('listitem').filter({ hasText: NEW_USER.lastName });
  await item.getByRole('button', { name: 'Accetta' }).click();
  await page.getByRole('link', { name: PROJECT_TITLE }).click();
  await page.getByRole('tab', { name: 'Team' }).click();
  await expect(page.getByText(`${NEW_USER.firstName} ${NEW_USER.lastName}`)).toBeVisible();
});

async function login(page: import('@playwright/test').Page, user: { email: string; password: string }) {
  await page.goto('/accedi');
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(user.password);
  await page.getByRole('button', { name: 'Accedi' }).click();
  await expect(page).not.toHaveURL(/\/accedi/);
}
