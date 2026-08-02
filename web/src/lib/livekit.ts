import { Room } from 'livekit-client';

export class TranslatorBroadcastConnection {
  private room: Room | null = null;

  async connectAndPublish(url: string, token: string): Promise<void> {
    this.room = new Room();
    await this.room.connect(url, token);
    await this.room.localParticipant.setMicrophoneEnabled(true);
  }

  async mute(): Promise<void> {
    await this.room?.localParticipant.setMicrophoneEnabled(false);
  }

  async unmute(): Promise<void> {
    await this.room?.localParticipant.setMicrophoneEnabled(true);
  }

  async disconnect(): Promise<void> {
    await this.room?.disconnect();
    this.room = null;
  }
}
