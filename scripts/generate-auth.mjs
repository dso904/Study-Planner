import { randomBytes } from 'node:crypto';

// This is a server secret, independent of any person's password.
// Keep the same value on all trusted instances of one installation.
if (!process.stdout.isTTY || process.env.CI || process.env.VERCEL) {
    console.error('Use an interactive private terminal to generate the session secret.');
    process.exitCode = 1;
} else {
    console.log('Store privately. Changing this value invalidates outstanding session proofs.');
    console.log('PLANNER_SESSION_SECRET=' + randomBytes(32).toString('hex'));
}
