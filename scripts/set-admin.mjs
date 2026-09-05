import { readFileSync } from 'node:fs';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const [, , serviceAccountPath, emailOrUid] = process.argv;
if (!serviceAccountPath || !emailOrUid) {
  console.error('Usage: node scripts/set-admin.mjs <service-account-json> <email-or-uid>');
  process.exit(1);
}
const serviceAccount = JSON.parse(readFileSync(serviceAccountPath, 'utf8'));
initializeApp({ credential: cert(serviceAccount) });
const auth = getAuth();
const user = emailOrUid.includes('@') ? await auth.getUserByEmail(emailOrUid) : await auth.getUser(emailOrUid);
const claims = { ...(user.customClaims || {}), admin: true };
await auth.setCustomUserClaims(user.uid, claims);
console.log(`Administrator role granted to ${user.email || user.uid}. Sign out and back in to refresh the ID token.`);
