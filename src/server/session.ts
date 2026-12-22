import 'server-only';
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { env } from './env';

export type Role = 'owner' | 'viewer';
const COOKIE = 'ocote_panel';
const HOURS = 8;
const derive = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
const secret = () => new TextEncoder().encode(env().SESSION_SECRET);

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`;
}

export async function checkPassword(password: string) {
  const [salt, hash] = (env().ADMIN_PASSWORD_HASH ?? '').split(':');
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, 'hex');
  const actual = await derive(password, Buffer.from(salt, 'hex'), 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export async function openSession(role: Role) {
  const token = await new SignJWT({ role }).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime(`${HOURS}h`).sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env().APP_URL.startsWith('https://'),
    path: '/',
    maxAge: HOURS * 3600,
  });
}

export async function closeSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentRole(): Promise<Role | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
    return payload.role === 'owner' || payload.role === 'viewer' ? payload.role : null;
  } catch {
    return null;
  }
}
