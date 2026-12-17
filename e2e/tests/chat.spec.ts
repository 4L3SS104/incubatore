import { type Browser, expect, type Page, test, type TestInfo } from '@playwright/test';
import { login } from './support/login';

/**
 * Chat base (extra): due persone si scrivono e i messaggi arrivano in tempo reale (WebSocket),
 * ognuna nel suo browser, senza ricaricare la pagina.
 * Desktop e mobile girano in parallelo: ognuno usa una sua coppia di account del seed,
 * così le due prove non scrivono nella stessa conversazione.
 */

const PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'Demo123!';
const PAIRS = {
  desktop: {
    sender: { email: 'studente@studenti.itsincom.it', name: 'Giulia Bianchi' },
    receiver: { email: 'studente2@studenti.itsincom.it', name: 'Marco Rossi' },
  },
  mobile: {
    sender: { email: 'luca.verdi@studenti.itsincom.it', name: 'Luca Verdi' },
    receiver: { email: 'chiara.conti@studenti.itsincom.it', name: 'Chiara Conti' },
  },
} as const;

test('due persone si scrivono in chat e i messaggi arrivano senza ricaricare', async ({ page, browser }, testInfo) => {
  const { sender, receiver } = PAIRS[testInfo.project.name as keyof typeof PAIRS];
  const stamp = Date.now();
  const first = `Ciao ${receiver.name.split(' ')[0]}, ti va di lavorare insieme? (${stamp})`;
  const reply = `Volentieri, sentiamoci domani! (${stamp})`;

  // Chi riceve ha la pagina Chat già aperta in un altro browser.
  const other = await newUserPage(browser, testInfo);
  await login(other, { email: receiver.email, password: PASSWORD });
  await other.goto('/chat');
  await expect(other.getByRole('heading', { level: 1, name: 'Chat' })).toBeVisible();

  // Chi scrive trova la persona in Esplora e apre la chat dal suo profilo.
  await login(page, { email: sender.email, password: PASSWORD });
  await page.goto(`/esplora?scheda=persone&q=${encodeURIComponent(receiver.name)}`);
  await page.getByRole('article').getByRole('link', { name: receiver.name, exact: true }).click();
  await expect(page).toHaveURL(/\/utenti\/[0-9a-f-]{36}$/);
  await page.getByRole('button', { name: 'Messaggio', exact: true }).click();
  await expect(page).toHaveURL(/\/chat\/[0-9a-f-]{36}$/);

  // Invio con il tasto Invio: il messaggio compare e il campo si svuota.
  const field = page.getByRole('textbox', { name: `Messaggio per ${receiver.name}` });
  await field.fill(first);
  await field.press('Enter');
  const senderLog = page.getByRole('log', { name: `Messaggi con ${receiver.name}` });
  await expect(senderLog).toContainText(first);
  await expect(field).toHaveValue('');

  // Chi riceve vede la chat salire in lista con il messaggio non letto, senza ricaricare.
  const item = other.getByRole('link').filter({ hasText: sender.name }).filter({ hasText: first });
  await expect(item).toContainText('non letti');
  await item.click();
  await expect(other.getByRole('log', { name: `Messaggi con ${sender.name}` })).toContainText(first);

  // Risponde con il bottone Invia: chi ha scritto lo vede arrivare nella conversazione aperta.
  await other.getByRole('textbox', { name: `Messaggio per ${sender.name}` }).fill(reply);
  await other.getByRole('button', { name: 'Invia' }).click();
  await expect(senderLog).toContainText(reply);

  // I messaggi sono salvati: dopo aver ricaricato ci sono ancora, nell'ordine giusto.
  await page.reload();
  await expect(senderLog).toContainText(new RegExp(`${escapeRegExp(first)}[\\s\\S]*${escapeRegExp(reply)}`));

  await other.context().close();
});

/** Un secondo browser con lo stesso dispositivo del progetto (desktop o Pixel 7). */
async function newUserPage(browser: Browser, testInfo: TestInfo): Promise<Page> {
  const { baseURL, locale, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = testInfo.project.use;
  const context = await browser.newContext({ baseURL, locale, viewport, userAgent, deviceScaleFactor, isMobile, hasTouch });
  return context.newPage();
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
