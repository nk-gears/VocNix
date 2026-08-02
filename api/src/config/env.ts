import { config as loadEnv } from 'dotenv';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRootEnv = path.resolve(here, '../../../.env');

// Prefer the repo-root .env (the single shared credentials file for this
// project) and fall back to api/.env for a standalone checkout of api/ alone.
loadEnv({ path: existsSync(repoRootEnv) ? repoRootEnv : path.resolve(here, '../../.env') });

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 3000),
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  supabaseUrl: required('SUPABASE_URL'),
  supabasePublishableKey: required('SUPABASE_PUBLISHABLE_KEY'),
  supabaseSecretKey: required('SUPABASE_SECRET_KEY'),
  supabaseJwksUrl: required('SUPABASE_JWKS_URL'),
  translatorSessionSecret: required('TRANSLATOR_SESSION_SECRET'),
};
