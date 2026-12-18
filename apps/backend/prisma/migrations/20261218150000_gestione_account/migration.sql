-- RF-02/RF-15: notifica agli admin per le nuove richieste di registrazione.
ALTER TYPE "NotificationType" ADD VALUE 'NUOVA_REGISTRAZIONE';

-- RF-03: account eliminato da un admin (dati personali cancellati, la riga resta per progetti e storico).
ALTER TYPE "AccountStatus" ADD VALUE 'ELIMINATO';

-- RF-03 e RF-04: nuove azioni nel log admin.
ALTER TYPE "AdminAction" ADD VALUE 'ACCOUNT_CREATO';
ALTER TYPE "AdminAction" ADD VALUE 'ACCOUNT_ELIMINATO';
ALTER TYPE "AdminAction" ADD VALUE 'LINK_PASSWORD_CREATO';
