<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { API_BASE } from '../../lib/apiBase';
import { AudienceListenerConnection } from '../../lib/livekitListener';
import { getListenerId } from '../../lib/listenerIdentity';

const route = useRoute();
const token = route.params.token as string;
const connection = new AudienceListenerConnection();

const eventTitle = ref('');
const languageCode = ref('');
const roomStatus = ref<'inactive' | 'live' | 'paused' | 'ended' | ''>('');
const connected = ref(false);
const listenerCount = ref(0);
const error = ref('');

let statusPoll: ReturnType<typeof setInterval> | null = null;
let countPoll: ReturnType<typeof setInterval> | null = null;

async function refreshRoom() {
  try {
    const res = await fetch(`${API_BASE}/audience/room/${token}`);
    const body = await res.json();
    if (!res.ok) {
      roomStatus.value = 'ended';
      error.value = body.error?.message ?? 'This link is no longer valid.';
      return;
    }
    eventTitle.value = body.event.title;
    languageCode.value = body.room.languageCode;
    roomStatus.value = body.event.status === 'ended' ? 'ended' : body.room.status;
  } catch {
    // transient — next poll retries
  }
}

async function refreshListenerCount() {
  try {
    const res = await fetch(`${API_BASE}/audience/room/${token}/listener-count`);
    const body = await res.json();
    if (res.ok) listenerCount.value = body.listenerCount;
  } catch {
    // transient
  }
}

async function onPlay() {
  error.value = '';
  try {
    const res = await fetch(`${API_BASE}/audience/room/${token}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listenerId: getListenerId() }),
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error?.message ?? 'Failed to connect.');

    await connection.connect(body.url, body.token);
    connected.value = true;
    countPoll = setInterval(refreshListenerCount, 15000);
    refreshListenerCount();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to start listening.';
  }
}

async function onStop() {
  await connection.disconnect();
  connected.value = false;
  if (countPoll) clearInterval(countPoll);
  countPoll = null;
}

onMounted(() => {
  refreshRoom();
  statusPoll = setInterval(refreshRoom, 8000);
});

onUnmounted(() => {
  if (statusPoll) clearInterval(statusPoll);
  if (countPoll) clearInterval(countPoll);
  connection.disconnect();
});
</script>

<template>
  <div class="phone-wrap" style="padding-top: 16px;">
    <div class="phone phone-dark">
      <div style="padding: 22px 24px 0; display: flex; justify-content: space-between; align-items: flex-start;">
        <div>
          <div style="font-size: 15.5px; font-weight: 700;">{{ eventTitle }}</div>
          <div style="font-size: 12px; color: #C7BCF0; margin-top: 3px;">{{ languageCode }}</div>
        </div>
        <span v-if="roomStatus === 'live'" class="badge badge-live" style="background: rgba(16,185,129,0.16); color: #6EE7B7;">
          <span class="dot"></span>Live
        </span>
        <span v-else-if="roomStatus === 'paused'" class="badge badge-warning">Paused</span>
      </div>

      <div style="display: flex; flex-direction: column; align-items: center; padding: 30px 24px 6px;">
        <template v-if="roomStatus === 'inactive'">
          <p style="color: #C7BCF0; font-size: 14px; text-align: center;">The translator hasn't started broadcasting yet. This page will update automatically.</p>
        </template>
        <template v-else-if="roomStatus === 'ended'">
          <p style="color: #C7BCF0; font-size: 14px; text-align: center;">{{ error || 'This event has ended.' }}</p>
        </template>
        <template v-else>
          <div style="width: 172px; height: 172px; border-radius: 50%; background: conic-gradient(from 0deg, var(--primary-300), var(--primary) 45%, var(--primary-600) 75%, var(--primary-300) 100%); display: flex; align-items: center; justify-content: center; padding: 8px;">
            <div style="width: 100%; height: 100%; border-radius: 50%; background: #241B45; display: flex; align-items: center; justify-content: center;">
              <button
                style="width: 74px; height: 74px; border-radius: 50%; background: #fff; border: none; display: flex; align-items: center; justify-content: center; cursor: pointer;"
                @click="connected ? onStop() : onPlay()"
              >
                <svg v-if="!connected" viewBox="0 0 24 24" width="28" height="28" style="fill: var(--primary);"><path d="M8 5v14l11-7z"/></svg>
                <svg v-else viewBox="0 0 24 24" width="24" height="24" style="fill: var(--danger);"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
              </button>
            </div>
          </div>
          <div style="margin-top: 20px; font-size: 15px; font-weight: 700;">
            {{ connected ? (roomStatus === 'paused' ? 'Translator paused' : 'Listening…') : 'Tap to Listen' }}
          </div>
        </template>

        <p v-if="error && roomStatus !== 'ended'" class="field-hint" style="color: #FCA5A5; margin-top: 10px;">{{ error }}</p>
      </div>

      <div v-if="connected" style="text-align: center; padding: 14px 24px 24px; font-size: 11.5px; color: #8E80C4;">
        {{ listenerCount }} listening now · Powered by VocNix
      </div>
    </div>
  </div>
</template>
