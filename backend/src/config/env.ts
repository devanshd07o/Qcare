import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function required(key: string): string {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required env var: ${key}`);
  return value;
}

function parseOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

function parseKeys(raw?: string): string[] {
  return (raw ?? '')
    .split(',')
    .map((key) => key.trim())
    .filter(Boolean);
}

const frontendUrlRaw = process.env['FRONTEND_URL'] ?? 'http://localhost:3000,http://localhost:5173';

export const env = {
  PORT: parseInt(process.env['PORT'] ?? '4000', 10),
  NODE_ENV: process.env['NODE_ENV'] ?? 'development',
  IS_PROD: process.env['NODE_ENV'] === 'production',

  DATABASE_URL: required('DATABASE_URL'),

  JWT_ACCESS_SECRET: required('JWT_ACCESS_SECRET'),
  JWT_REFRESH_SECRET: required('JWT_REFRESH_SECRET'),
  JWT_ACCESS_EXPIRES_IN: process.env['JWT_ACCESS_EXPIRES_IN'] ?? '15m',
  JWT_REFRESH_EXPIRES_IN: process.env['JWT_REFRESH_EXPIRES_IN'] ?? '7d',

  FRONTEND_URL: frontendUrlRaw,
  FRONTEND_ORIGINS: parseOrigins(frontendUrlRaw),
  GROQ_API_KEYS: parseKeys(process.env['GROQ_API_KEY']),
} as const;
