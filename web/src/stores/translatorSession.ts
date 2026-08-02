import { defineStore } from 'pinia';
import { API_BASE } from '../lib/apiBase';

const STORAGE_KEY = 'vocnix-translator-session';

interface TranslatorSessionState {
  sessionToken: string | null;
  room: { eventTitle: string; languageCode: string } | null;
}

async function translatorFetch(path: string, sessionToken: string, options: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionToken}`,
      ...(options.headers as Record<string, string> | undefined),
    },
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error?.message ?? 'Request failed.');
  return body;
}

export const useTranslatorSessionStore = defineStore('translatorSession', {
  state: (): TranslatorSessionState => {
    const saved = sessionStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : { sessionToken: null, room: null };
  },

  actions: {
    async login(translatorLinkToken: string, password: string, email?: string) {
      const res = await fetch(`${API_BASE}/translator/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ translatorLinkToken, password, email }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error?.message ?? 'Login failed.');

      this.sessionToken = body.sessionToken;
      this.room = body.room;
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ sessionToken: this.sessionToken, room: this.room }));
    },

    async call(path: string, options: RequestInit = {}) {
      if (!this.sessionToken) throw new Error('Not logged in.');
      return translatorFetch(path, this.sessionToken, options);
    },

    logout() {
      this.sessionToken = null;
      this.room = null;
      sessionStorage.removeItem(STORAGE_KEY);
    },
  },
});
