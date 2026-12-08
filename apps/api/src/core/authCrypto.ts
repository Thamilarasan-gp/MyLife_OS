import crypto from 'node:crypto';
import argon2 from 'argon2';
import { SignJWT, createRemoteJWKSet, jwtVerify } from 'jose';
import type { AppEnv } from '../config/env.js';
import { AppError } from './errors.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_DAYS = 30;

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function verifyPassword(hash: string, plain: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function generateOtpCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function hashOtpCode(
  email: string,
  purpose: string,
  code: string,
  secret: string,
): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${email.toLowerCase()}:${purpose}:${code}`)
    .digest('hex');
}

export async function signAccessJwt(userId: string, secret: string): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setIssuer('mylife-os-api')
    .setAudience('mylife-os-mobile')
    .setExpirationTime(`${ACCESS_TOKEN_TTL_SECONDS}s`)
    .sign(key);
}

export async function verifyAccessJwt(token: string, secret: string): Promise<{ userId: string }> {
  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key, {
      issuer: 'mylife-os-api',
      audience: 'mylife-os-mobile',
    });
    if (!payload.sub || !/^[a-fA-F0-9]{24}$/.test(payload.sub)) {
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid token subject');
    }
    return { userId: payload.sub };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token');
  }
}

export interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  fullName: string;
  emailVerified: boolean;
}

export type GoogleIdTokenVerifier = (idToken: string) => Promise<VerifiedGoogleIdentity>;

const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

export function createGoogleIdTokenVerifier(env: AppEnv): GoogleIdTokenVerifier {
  return async (idToken: string): Promise<VerifiedGoogleIdentity> => {
    if (!env.GOOGLE_CLIENT_ID) {
      throw new AppError(503, 'FORBIDDEN', 'Google Sign-In is not configured on this server');
    }
    try {
      const { payload } = await jwtVerify(idToken, GOOGLE_JWKS, {
        issuer: ['https://accounts.google.com', 'accounts.google.com'],
        audience: env.GOOGLE_CLIENT_ID,
      });
      const email = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
      const sub = typeof payload.sub === 'string' ? payload.sub : '';
      const fullName = typeof payload.name === 'string' && payload.name.length >= 2
        ? payload.name
        : email.split('@')[0] || 'MyLife User';
      const emailVerified = payload.email_verified === true;

      if (!email || !sub || !emailVerified) {
        throw new AppError(401, 'UNAUTHORIZED', 'Google account email must be verified');
      }
      return { sub, email, fullName, emailVerified };
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(401, 'UNAUTHORIZED', 'Invalid Google ID token');
    }
  };
}
