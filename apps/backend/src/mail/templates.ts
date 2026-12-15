/**
 * Testi delle email, in italiano. Restano qui e non nei service,
 * così si correggono senza toccare la logica.
 */
export interface MailContent {
  subject: string;
  text: string;
  html: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function verifyEmailTemplate(firstName: string, link: string): MailContent {
  const name = escapeHtml(firstName);
  const href = escapeHtml(link);
  return {
    subject: 'Nido · conferma la tua email',
    text: [
      `Ciao ${firstName},`,
      '',
      'grazie per esserti registrato su Nido. Per confermare la tua email apri questo link:',
      link,
      '',
      'Il link vale 24 ore e si può usare una sola volta.',
      "Dopo la verifica l'account dovrà essere approvato dalla segreteria.",
      '',
      "Se non sei stato tu a registrarti, ignora questa email.",
    ].join('\n'),
    html: `<p>Ciao ${name},</p>
<p>grazie per esserti registrato su Nido. Per confermare la tua email premi il pulsante:</p>
<p><a href="${href}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#fff;border-radius:6px;text-decoration:none">Conferma email</a></p>
<p>Oppure copia questo indirizzo nel browser:<br>${href}</p>
<p>Il link vale 24 ore e si può usare una sola volta. Dopo la verifica l'account dovrà essere approvato dalla segreteria.</p>
<p>Se non sei stato tu a registrarti, ignora questa email.</p>`,
  };
}

export function resetPasswordTemplate(firstName: string, link: string): MailContent {
  const name = escapeHtml(firstName);
  const href = escapeHtml(link);
  return {
    subject: 'Nido · reimposta la password',
    text: [
      `Ciao ${firstName},`,
      '',
      'abbiamo ricevuto una richiesta per reimpostare la password del tuo account Nido. Per sceglierne una nuova apri questo link:',
      link,
      '',
      'Il link vale 1 ora e si può usare una sola volta. Dopo il cambio tutte le sessioni aperte verranno chiuse.',
      '',
      'Se non sei stato tu a chiederlo, ignora questa email: la password resta quella di prima.',
    ].join('\n'),
    html: `<p>Ciao ${name},</p>
<p>abbiamo ricevuto una richiesta per reimpostare la password del tuo account Nido. Per sceglierne una nuova premi il pulsante:</p>
<p><a href="${href}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#fff;border-radius:6px;text-decoration:none">Reimposta la password</a></p>
<p>Oppure copia questo indirizzo nel browser:<br>${href}</p>
<p>Il link vale 1 ora e si può usare una sola volta. Dopo il cambio tutte le sessioni aperte verranno chiuse.</p>
<p>Se non sei stato tu a chiederlo, ignora questa email: la password resta quella di prima.</p>`,
  };
}

export function accountApprovedTemplate(firstName: string, link: string): MailContent {
  const name = escapeHtml(firstName);
  const href = escapeHtml(link);
  return {
    subject: 'Nido · il tuo account è stato approvato',
    text: [
      `Ciao ${firstName},`,
      '',
      'la segreteria ha approvato il tuo account: ora puoi accedere a Nido.',
      link,
    ].join('\n'),
    html: `<p>Ciao ${name},</p>
<p>la segreteria ha approvato il tuo account: ora puoi accedere a Nido.</p>
<p><a href="${href}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#fff;border-radius:6px;text-decoration:none">Accedi</a></p>`,
  };
}

export function accountRejectedTemplate(firstName: string, reason?: string | null): MailContent {
  const name = escapeHtml(firstName);
  const reasonText = reason ? `Motivo: ${reason}` : 'Non è stato indicato un motivo.';
  return {
    subject: 'Nido · la tua richiesta di account non è stata approvata',
    text: [
      `Ciao ${firstName},`,
      '',
      'la segreteria non ha approvato la tua richiesta di account su Nido.',
      reasonText,
      '',
      'Se pensi che sia un errore, contatta la segreteria della scuola.',
    ].join('\n'),
    html: `<p>Ciao ${name},</p>
<p>la segreteria non ha approvato la tua richiesta di account su Nido.</p>
<p>${escapeHtml(reasonText)}</p>
<p>Se pensi che sia un errore, contatta la segreteria della scuola.</p>`,
  };
}
