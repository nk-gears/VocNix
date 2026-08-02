// Dev: the Vite dev server (5173) and the Express API (3000) run on separate
// ports. Production: the API is deployed alongside this app under /api on the
// same origin (see repo-root vercel.json), so a relative path is correct there.
export const API_BASE = import.meta.env.DEV ? 'http://localhost:3000/api' : '/api';
