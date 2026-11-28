import 'dotenv/config';
import { getAdminCredential, getDbMode, hashPassword, initDb, upsertAdminCredential } from '../server/db.ts';

async function main(): Promise<void> {
  const cliPassword = process.argv.slice(2).find((arg) => arg !== '--');
  const rawPassword = cliPassword ?? process.env.ADMIN_NEW_PASSWORD ?? '';
  const newPassword = rawPassword.trim();

  if (newPassword.length < 8) {
    console.error(
      'Usage: npm run admin:reset -- "<new-password-min-8-chars>" (or set ADMIN_NEW_PASSWORD)',
    );
    process.exitCode = 1;
    return;
  }

  await initDb();
  const existing = await getAdminCredential();
  const { salt, hash } = hashPassword(newPassword);

  await upsertAdminCredential({
    salt,
    hash,
    createdAt: new Date().toISOString(),
  });

  const envNotice = process.env.ADMIN_PASSCODE?.trim()
    ? ' Note: ADMIN_PASSCODE is currently set in your environment and overrides database login.'
    : '';

  console.log(
    `[RAASTA Admin Reset] ${existing ? 'Updated existing' : 'Created new'} admin credential in ${getDbMode()}.${envNotice}`,
  );
}

void main().catch((err) => {
  console.error('[RAASTA Admin Reset Failed]', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
