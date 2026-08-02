import vue from '@vitejs/plugin-vue';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Reads the shared repo-root .env. Only the two public-safe keys are
  // explicitly forwarded to the client bundle — never SUPABASE_SECRET_KEY or
  // SUPABASE_JWKS_URL, which must stay server-only (api/).
  const rootEnv = loadEnv(mode, path.resolve(__dirname, '..'), '');

  return {
    plugins: [vue()],
    define: {
      'import.meta.env.SUPABASE_URL': JSON.stringify(rootEnv.SUPABASE_URL ?? ''),
      'import.meta.env.SUPABASE_PUBLISHABLE_KEY': JSON.stringify(
        rootEnv.SUPABASE_PUBLISHABLE_KEY ?? '',
      ),
    },
    server: {
      port: 5173,
    },
  };
});
