<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { TranslatorBroadcastConnection } from '../../lib/livekit';
import { useTranslatorSessionStore } from '../../stores/translatorSession';

const session = useTranslatorSessionStore();
const router = useRouter();
const connection = new TranslatorBroadcastConnection();

type Phase = 'idle' | 'live' | 'paused' | 'ended';
const phase = ref<Phase>('idle');
const error = ref('');
const notification = ref('');
const listenerCount = ref(0);
const elapsedSeconds = ref(0);
const busy = ref(false);

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
let tickTimer: ReturnType<typeof setInterval> | null = null;

function startTicking() {
  if (tickTimer) return;
  tickTimer = setInterval(() => {
    if (phase.value === 'live') elapsedSeconds.value += 1;
  }, 1000);
}

function stopTicking() {
  if (tickTimer) clearInterval(tickTimer);
  tickTimer = null;
}

function formatTimer(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

async function runHeartbeat() {
  try {
    const body = await session.call('/translator/heartbeat', { method: 'POST' });
    if (body.autoStopped) {
      notification.value = 'Your monthly translation limit was reached — broadcast stopped.';
      await connection.disconnect();
      phase.value = 'ended';
      stopHeartbeat();
      stopTicking();
      return;
    }
    listenerCount.value = body.listenerCount;
  } catch {
    // transient heartbeat failure — next tick retries
  }
}

function startHeartbeat() {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(runHeartbeat, 20000);
}

function stopHeartbeat() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  heartbeatTimer = null;
}

async function onStart() {
  error.value = '';
  busy.value = true;
  try {
    const body = await session.call('/translator/start', { method: 'POST' });
    await connection.connectAndPublish(body.livekit.url, body.livekit.token);
    elapsedSeconds.value = 0;
    phase.value = 'live';
    startTicking();
    startHeartbeat();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to start broadcasting.';
  } finally {
    busy.value = false;
  }
}

async function onPause() {
  busy.value = true;
  try {
    await session.call('/translator/pause', { method: 'POST' });
    await connection.mute();
    phase.value = 'paused';
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to pause.';
  } finally {
    busy.value = false;
  }
}

async function onResume() {
  busy.value = true;
  try {
    await session.call('/translator/resume', { method: 'POST' });
    await connection.unmute();
    phase.value = 'live';
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to resume.';
  } finally {
    busy.value = false;
  }
}

async function onEnd() {
  busy.value = true;
  try {
    await session.call('/translator/end', { method: 'POST' });
    await connection.disconnect();
    phase.value = 'ended';
    stopHeartbeat();
    stopTicking();
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Failed to end broadcast.';
  } finally {
    busy.value = false;
  }
}

const timerLabel = computed(() => formatTimer(elapsedSeconds.value));

onMounted(() => {
  if (!session.sessionToken) {
    router.push({ name: 'login' });
  }
});

onUnmounted(() => {
  stopHeartbeat();
  stopTicking();
});
</script>

<template>
  <div class="phone-wrap" style="padding-top: 16px;">
    <div class="phone phone-dark">
      <div style="padding: 22px 24px 0; display: flex; justify-content: space-between; align-items: flex-start;">
        <div>
          <div style="font-size: 15.5px; font-weight: 700;">{{ session.room?.eventTitle }}</div>
          <div style="font-size: 12px; color: #C7BCF0; margin-top: 3px;">{{ session.room?.languageCode }} room</div>
        </div>
        <span v-if="phase === 'live'" class="badge badge-live" style="background: rgba(16,185,129,0.16); color: #6EE7B7;">
          <span class="dot"></span>Live
        </span>
        <span v-else-if="phase === 'paused'" class="badge badge-warning">Paused</span>
      </div>

      <div style="display: flex; flex-direction: column; align-items: center; padding: 34px 24px 10px;">
        <div class="wave-ring" v-if="phase === 'live' || phase === 'paused'" style="width: 168px; height: 168px; border-radius: 50%; background: radial-gradient(circle, rgba(56,189,248,0.35) 0%, rgba(2,132,199,0.12) 60%, transparent 70%); display: flex; align-items: center; justify-content: center;">
          <div style="width: 116px; height: 116px; border-radius: 50%; background: var(--grad); display: flex; align-items: center; justify-content: center; box-shadow: 0 12px 30px rgba(2,132,199,0.5);"></div>
        </div>
        <div style="margin-top: 22px; font-size: 15px; font-weight: 700;">
          {{ phase === 'live' ? 'Broadcasting…' : phase === 'paused' ? 'Paused' : phase === 'ended' ? 'Ended' : 'Ready to start' }}
        </div>
      </div>

      <div v-if="notification" style="text-align: center; padding: 0 24px; color: #FCA5A5; font-size: 12.5px;">{{ notification }}</div>
      <div v-if="error" style="text-align: center; padding: 0 24px; color: #FCA5A5; font-size: 12.5px;">{{ error }}</div>

      <div v-if="phase !== 'idle'" style="display: flex; justify-content: center; gap: 28px; padding: 8px 24px 4px; text-align: center;">
        <div>
          <div style="font-size: 19px; font-weight: 700;">{{ listenerCount }}</div>
          <div style="font-size: 11px; color: #B7ACDE; text-transform: uppercase; letter-spacing: .04em;">Listeners</div>
        </div>
        <div style="width: 1px; background: rgba(255,255,255,0.12);"></div>
        <div>
          <div style="font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums;">{{ timerLabel }}</div>
          <div style="font-size: 11px; color: #B7ACDE; text-transform: uppercase; letter-spacing: .04em;">Session Time</div>
        </div>
      </div>

      <div style="display: flex; justify-content: center; gap: 20px; padding: 28px 24px 30px;">
        <button v-if="phase === 'idle' || phase === 'ended'" class="btn btn-primary btn-lg" :disabled="busy || phase === 'ended'" @click="onStart">
          Start Broadcasting
        </button>
        <template v-else>
          <button v-if="phase === 'live'" class="btn" style="background: #F59E0B; color: #1E1B2E; padding: 14px 22px; border-radius: 999px;" :disabled="busy" @click="onPause">
            Pause
          </button>
          <button v-else class="btn btn-primary" style="padding: 14px 22px; border-radius: 999px;" :disabled="busy" @click="onResume">
            Resume
          </button>
          <button class="btn btn-danger" style="padding: 14px 22px; border-radius: 999px;" :disabled="busy" @click="onEnd">
            End
          </button>
        </template>
      </div>

      <div style="text-align: center; padding-bottom: 20px;">
        <span style="font-size: 11.5px; color: #8E80C4;">Pause mutes your mic — listeners hear silence, connection stays live.</span>
      </div>
    </div>
  </div>
</template>
