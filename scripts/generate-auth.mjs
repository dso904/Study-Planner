import { randomBytes } from 'node:crypto';
import { makeVerifier, passwordDigest } from '../src/lib/password.mjs';

const password = randomBytes(24).toString('base64url');
const verifier = await makeVerifier(passwordDigest(password));
console.log('Store this admin password in a password manager. Keep this output private.');
console.log(password);
console.log('\nCopy this line into .env.local. For hosting, set the same server-only variable using the value after "=".\n');
console.log('PLANNER_PASSWORD_HASH=' + verifier);
