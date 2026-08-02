import { defineStore } from 'pinia';
import { authedFetch } from '../lib/authedFetch';

export interface EventSummary {
  id: string;
  title: string;
  startsAt: string;
  location: string | null;
  status: string;
  adminPaused: boolean;
  languageCount: number;
}

export interface EventDetail {
  id: string;
  title: string;
  startsAt: string;
  location: string | null;
  status: string;
  defaultSpeakerLanguage: string;
  onlyAssignedTranslatorCanBroadcast: boolean;
  adminPaused: boolean;
  languages: { id: string; languageCode: string; status: string }[];
}

export interface CreateEventInput {
  title: string;
  startsAt: string;
  location?: string;
  defaultSpeakerLanguage: string;
  targetLanguages: string[];
  onlyAssignedTranslatorCanBroadcast?: boolean;
}

interface EventsState {
  events: EventSummary[];
  current: EventDetail | null;
}

export const useEventsStore = defineStore('events', {
  state: (): EventsState => ({
    events: [],
    current: null,
  }),

  actions: {
    async list(status?: string) {
      const query = status ? `?status=${encodeURIComponent(status)}` : '';
      const body = await authedFetch(`/events${query}`);
      this.events = body.events;
    },

    async getById(id: string) {
      const body = await authedFetch(`/events/${id}`);
      this.current = body.event;
    },

    async create(input: CreateEventInput) {
      const body = await authedFetch('/events', { method: 'POST', body: JSON.stringify(input) });
      return body.event as { id: string };
    },

    async end(id: string) {
      await authedFetch(`/events/${id}/end`, { method: 'POST' });
      await this.getById(id);
    },
  },
});
