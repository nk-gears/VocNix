import { RemoteTrack, Room, RoomEvent, Track } from 'livekit-client';

export class AudienceListenerConnection {
  private room: Room | null = null;
  private audioEl: HTMLAudioElement | null = null;

  async connect(url: string, token: string): Promise<void> {
    this.room = new Room();

    this.room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
      if (track.kind !== Track.Kind.Audio) return;
      this.audioEl = track.attach();
      document.body.appendChild(this.audioEl);
    });

    await this.room.connect(url, token);
  }

  async disconnect(): Promise<void> {
    await this.room?.disconnect();
    this.room = null;
    this.audioEl?.remove();
    this.audioEl = null;
  }
}
