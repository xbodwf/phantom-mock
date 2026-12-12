import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { EncryptJWT, jwtDecrypt, importPKCS8, importSPKI } from 'jose';
import type { NodeTokenPayload } from './types.js';

/**
 * JWE (JSON Web Encryption): payload is AES-256-GCM encrypted, and the
 * content key is wrapped with RSA-OAEP-256 — nothing in the token is
 * readable or forgeable without the server's RSA private key.
 */
const PRIVATE_KEY_PATH =
  process.env.JWT_PRIVATE_KEY_PATH ?? path.resolve(process.cwd(), '.jwt-private.pem');
const PUBLIC_KEY_PATH =
  process.env.JWT_PUBLIC_KEY_PATH ?? path.resolve(process.cwd(), '.jwt-public.pem');

function ensureKeyPair(): void {
  if (fs.existsSync(PRIVATE_KEY_PATH) && fs.existsSync(PUBLIC_KEY_PATH)) return;
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  fs.mkdirSync(path.dirname(PRIVATE_KEY_PATH), { recursive: true });
  fs.writeFileSync(PRIVATE_KEY_PATH, privateKey, { mode: 0o600 });
  fs.writeFileSync(PUBLIC_KEY_PATH, publicKey);
  console.log(`[auth] generated RSA JWE key pair: ${PRIVATE_KEY_PATH}`);
}

let cachedPublic: Promise<CryptoKey> | null = null;
let cachedPrivate: Promise<CryptoKey> | null = null;

function getKeys() {
  ensureKeyPair();
  if (!cachedPublic) cachedPublic = importSPKI(fs.readFileSync(PUBLIC_KEY_PATH, 'utf8'), 'RSA-OAEP-256');
  if (!cachedPrivate) cachedPrivate = importPKCS8(fs.readFileSync(PRIVATE_KEY_PATH, 'utf8'), 'RSA-OAEP-256');
  return { publicKey: cachedPublic, privateKey: cachedPrivate };
}

export interface JWTPayload {
  userId: string;
  username: string;
  role: 'user' | 'admin';
  iat?: number;
  exp?: number;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

async function encryptJwe(payload: Record<string, unknown>, expiresIn: string): Promise<string> {
  const clean = JSON.parse(JSON.stringify(payload));
  const publicKey = await getKeys().publicKey;
  return new EncryptJWT(clean)
    .setProtectedHeader({ alg: 'RSA-OAEP-256', enc: 'A256GCM' })
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .encrypt(publicKey);
}

async function decryptJwe(token: string): Promise<Record<string, any> | null> {
  try {
    const privateKey = await getKeys().privateKey;
    const { payload } = await jwtDecrypt(token, privateKey);
    return payload as Record<string, any>;
  } catch {
    return null;
  }
}

export async function generateToken(
  payload: Omit<JWTPayload, 'iat' | 'exp'>,
  expiresIn: string = process.env.JWT_TTL || '24h',
): Promise<string> {
  return encryptJwe({ ...payload, tokenType: 'access' }, expiresIn);
}

export async function generateRefreshToken(userId: string, expiresIn: string = '7d'): Promise<string> {
  return encryptJwe({ userId, tokenType: 'refresh' }, expiresIn);
}

export async function verifyToken(token: string): Promise<JWTPayload | null> {
  const payload = await decryptJwe(token);
  if (!payload || !payload.userId) return null;
  if (payload.tokenType && payload.tokenType !== 'access') return null;
  return payload as JWTPayload;
}

export async function generateNodeToken(
  payload: { nodeId: string; tokenVersion: number },
  expiresIn: string = '30d',
): Promise<string> {
  return encryptJwe(
    { nodeId: payload.nodeId, role: 'node', tokenVersion: payload.tokenVersion, tokenType: 'node' },
    expiresIn,
  );
}

export async function verifyNodeToken(token: string): Promise<NodeTokenPayload | null> {
  const payload = await decryptJwe(token);
  if (!payload || payload.role !== 'node' || !payload.nodeId) return null;
  return payload as NodeTokenPayload;
}

export async function verifyRefreshToken(token: string): Promise<{ userId: string } | null> {
  const payload = await decryptJwe(token);
  if (!payload || !payload.userId) return null;
  if (payload.tokenType && payload.tokenType !== 'refresh') return null;
  return { userId: String(payload.userId) };
}

export function extractTokenFromHeader(authHeader?: string): string | null {
  if (!authHeader) return null;
  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0] !== 'Bearer') return null;
  return parts[1];
}
