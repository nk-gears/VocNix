import { defineStore } from 'pinia';
import { authedFetch } from '../lib/authedFetch';

export interface Room {
  id: string;
  languageCode: string;
  status: string;
  translatorLink: string;
  audienceLink: string;
  translator: { name: string; email: string } | null;
}

interface RoomsState {
  rooms: Room[];
  lastRevealedPassword: string | null;
  lastInvite: { translatorLink: string; translatorPassword?: string } | null;
}

export const useRoomsStore = defineStore('rooms', {
  state: (): RoomsState => ({
    rooms: [],
    lastRevealedPassword: null,
    lastInvite: null,
  }),

  actions: {
    async list(eventId: string) {
      const body = await authedFetch(`/rooms/${eventId}`);
      this.rooms = body.rooms;
    },

    async regenerateAudienceLink(roomId: string) {
      const body = await authedFetch(`/rooms/${roomId}/regenerate-audience-link`, { method: 'POST' });
      const room = this.rooms.find((r) => r.id === roomId);
      if (room) room.audienceLink = body.room.audienceLink;
    },

    async resetTranslatorPassword(roomId: string) {
      const body = await authedFetch(`/rooms/${roomId}/reset-translator-password`, { method: 'POST' });
      this.lastRevealedPassword = body.translatorPassword;
      return body.translatorPassword as string;
    },

    async assignTranslator(roomId: string, input: { name: string; email: string }) {
      const body = await authedFetch(`/rooms/${roomId}/assign-translator`, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      const room = this.rooms.find((r) => r.id === roomId);
      if (room) room.translator = body.translator;
      this.lastInvite = body.invite;
      return body.invite as { translatorLink: string; translatorPassword?: string };
    },
  },
});
