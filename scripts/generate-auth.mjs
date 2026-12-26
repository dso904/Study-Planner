import { randomBytes } from 'node:crypto';
import { makeVerifier, passwordDigest } from '../src/lib/password.mjs';

const password = randomBytes(24).toString('base64url');
const verifier = await makeVerifier(passwordDigest(password));
console.log('Store this admin password in a password manager. Keep this output private.');
console.log(password);
console.log('\nSet this server-only environment variable and redeploy.\n');
console.log('PLANNER_PASSWORD_HASH=' + verifier);
