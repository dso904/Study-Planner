import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
const options = { N: 2 ** 17, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };

// Prehashing lets existing installs migrate their verifier without knowing the password.
export function passwordDigest(password) {
    return createHash('sha256').update(password).digest();
}

export async function makeVerifier(digest) {
    const salt = randomBytes(16);
    const key = await derive(digest, salt, 32, options);
    return ['v1', salt.toString('hex'), key.toString('hex')].join('.');
}

export function validVerifier(value) {
    return typeof value === 'string' && /^v1\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value);
}

export async function checkPassword(password, verifier) {
    if (!validVerifier(verifier)) return false;
    const [, salt, key] = verifier.split('.');
    const candidate = await derive(passwordDigest(password), Buffer.from(salt, 'hex'), 32, options);
    return timingSafeEqual(candidate, Buffer.from(key, 'hex'));
}
