"""
Native Line-In / USB Audio Interface capture + LiveKit WebRTC publisher.

Features:
- Zero browser DSP (direct OS capture at 48 kHz via PortAudio/sounddevice)
- Channel modes: 'mix' (L+R mono), 'left' (Ch 1 mono), 'right' (Ch 2 mono), 'stereo'
- Software input gain boost (0% - 400%) with smooth tanh soft limiter
- Live L/R + RMS level metering even before going live (soundcheck mode)
- Automatic USB unplug / replug recovery by device NAME (keeps LiveKit room
  alive with silence frames while waiting, reattaches immediately on replug)
- Pauses VocNix session heartbeats if adapter stays unplugged >= 5 minutes
"""

from __future__ import annotations

import asyncio
import queue
import threading
import time
from dataclasses import dataclass
from typing import Callable, List, Optional, Tuple

try:
    import numpy as np
except ImportError:  # pragma: no cover
    np = None  # type: ignore

try:
    import sounddevice as sd
except ImportError:  # pragma: no cover
    sd = None  # type: ignore

try:
    from livekit import rtc
except ImportError:  # pragma: no cover
    rtc = None  # type: ignore

SAMPLE_RATE = 48000
BLOCK_SIZE = 960  # 20ms frame at 48kHz (ideal Opus frame duration)
UNPLUG_HEARTBEAT_PAUSE_SEC = 5 * 60  # Match server 5-min translator idle timeout
CALLBACK_STALE_SEC = 1.8
WATCHDOG_POLL_SEC = 1.5


@dataclass
class AudioInputDevice:
    index: int
    name: str
    max_input_channels: int
    default_sample_rate: float

    @property
    def label(self) -> str:
        ch = "stereo" if self.max_input_channels >= 2 else "mono"
        return f"{self.name} ({self.max_input_channels}ch {ch})"


def check_dependencies() -> List[str]:
    missing: List[str] = []
    if np is None:
        missing.append("numpy")
    if sd is None:
        missing.append("sounddevice")
    if rtc is None:
        missing.append("livekit")
    return missing


def refresh_audio_devices() -> None:
    """Re-initialize PortAudio so newly replugged USB adapters appear on macOS/Windows."""
    if sd is None:
        return
    try:
        sd._terminate()
        sd._initialize()
    except Exception:
        pass


def list_input_devices(refresh: bool = False) -> List[AudioInputDevice]:
    if sd is None:
        return []
    if refresh:
        refresh_audio_devices()
    devices: List[AudioInputDevice] = []
    try:
        for idx, dev in enumerate(sd.query_devices()):
            max_in = int(dev.get("max_input_channels", 0) or 0)
            if max_in > 0:
                devices.append(
                    AudioInputDevice(
                        index=idx,
                        name=str(dev.get("name", f"Input {idx}")),
                        max_input_channels=max_in,
                        default_sample_rate=float(dev.get("default_samplerate", SAMPLE_RATE) or SAMPLE_RATE),
                    )
                )
    except Exception:
        pass
    return devices


def find_device_by_name(target_name: str, refresh: bool = False) -> Optional[AudioInputDevice]:
    if not target_name:
        return None
    devices = list_input_devices(refresh=refresh)
    target_lower = target_name.lower().strip()
    # Exact match first
    for d in devices:
        if d.name.lower().strip() == target_lower:
            return d
    # Substring fallback (handles USB suffix numbering differences on macOS/Windows)
    for d in devices:
        if target_lower in d.name.lower() or d.name.lower() in target_lower:
            return d
    return None


def _soft_limit(samples: "np.ndarray") -> "np.ndarray":
    """Gentle soft limiter (linear below 0.7, smoothly approaches ±0.98 above)."""
    clipped = np.clip(samples, -4.0, 4.0)
    return np.tanh(clipped * 1.15) * 0.96


def _rms(arr: "np.ndarray") -> float:
    if arr.size == 0:
        return 0.0
    val = float(np.sqrt(np.mean(np.square(arr))))
    return max(0.0, min(1.0, val * 2.2))  # Scaled for readable VU bar


class LineInAudioEngine:
    def __init__(
        self,
        on_log: Optional[Callable[[str], None]] = None,
        on_status: Optional[Callable[[str], None]] = None,
        on_levels: Optional[Callable[[float, float, float], None]] = None,
    ):
        self._on_log = on_log or (lambda msg: None)
        self._on_status = on_status or (lambda status: None)
        self._on_levels = on_levels or (lambda l, r, out: None)

        # Live adjustable controls (safe across threads)
        self.channel_mode: str = "mix"  # 'mix' | 'left' | 'right' | 'stereo'
        self.gain: float = 1.0  # 0.0 - 4.0 (0% - 400%)
        self.muted: bool = False

        # Device & capture state
        self._target_device_name: str = ""
        self._stream: Optional["sd.InputStream"] = None
        self._running_monitor: bool = False
        self._is_live: bool = False
        self._device_connected: bool = False
        self._last_callback_ts: float = 0.0
        self._unplugged_since_ts: Optional[float] = None
        self._stop_event = threading.Event()

        # Frame queue from PortAudio callback -> LiveKit async loop
        self._frame_queue: "queue.Queue[bytes]" = queue.Queue(maxsize=40)
        self._output_channels: int = 1

        # LiveKit background event loop
        self._lk_thread: Optional[threading.Thread] = None
        self._lk_loop: Optional[asyncio.AbstractEventLoop] = None
        self._watchdog_thread: Optional[threading.Thread] = None
        self._lk_ready = threading.Event()
        self._lk_error: Optional[str] = None
        self._livekit_connected: bool = False

        # Callback refs to keep Heartbeat aware of device state
        self._on_device_lost: Optional[Callable[[], None]] = None
        self._on_device_restored: Optional[Callable[[], None]] = None

    def is_live(self) -> bool:
        return self._is_live

    def is_device_connected(self) -> bool:
        return self._device_connected

    def is_livekit_connected(self) -> bool:
        return self._livekit_connected

    def should_send_heartbeat(self) -> bool:
        """Heartbeat stays active while LiveKit is connected and adapter hasn't been missing >= 5 min."""
        if not self._is_live or not self._livekit_connected:
            return False
        if self._unplugged_since_ts is not None:
            if time.monotonic() - self._unplugged_since_ts >= UNPLUG_HEARTBEAT_PAUSE_SEC:
                return False
        return True

    def _log(self, msg: str) -> None:
        self._on_log(msg)

    def start_monitor(self, device_name: str) -> bool:
        """Open Line-In capture for live VU metering (soundcheck) before broadcasting."""
        self._target_device_name = device_name
        self._running_monitor = True
        ok = self._open_input_stream(device_name)
        if ok:
            self._log(f"Monitoring audio input: {device_name}")
        return ok

    def stop_monitor(self) -> None:
        self._running_monitor = False
        if not self._is_live:
            self._close_input_stream()
            self._on_levels(0.0, 0.0, 0.0)

    def _close_input_stream(self) -> None:
        stream = self._stream
        self._stream = None
        if stream is not None:
            try:
                stream.stop()
            except Exception:
                pass
            try:
                stream.close()
            except Exception:
                pass
        self._device_connected = False

    def _open_input_stream(self, device_name: str) -> bool:
        if sd is None or np is None:
            return False
        self._close_input_stream()

        dev = find_device_by_name(device_name, refresh=False)
        if dev is None:
            dev = find_device_by_name(device_name, refresh=True)
        if dev is None:
            return False

        in_channels = min(2, max(1, dev.max_input_channels))

        def audio_callback(indata: "np.ndarray", frames: int, time_info, status) -> None:
            self._last_callback_ts = time.monotonic()
            if status:
                # PortAudio overflow/underflow flags are normal occasionally; don't disconnect
                pass

            if indata.ndim == 1:
                left = indata.astype(np.float32)
                right = left
            elif indata.shape[1] >= 2:
                left = indata[:, 0].astype(np.float32)
                right = indata[:, 1].astype(np.float32)
            else:
                left = indata[:, 0].astype(np.float32)
                right = left

            l_level = _rms(left)
            r_level = _rms(right)

            # Channel routing
            mode = self.channel_mode
            if self.muted:
                processed = np.zeros((frames, self._output_channels), dtype=np.float32)
            elif self._output_channels == 2:
                if mode == "left":
                    mono = left * self.gain
                    processed = np.column_stack((mono, mono))
                elif mode == "right":
                    mono = right * self.gain
                    processed = np.column_stack((mono, mono))
                elif mode == "mix":
                    mono = 0.5 * (left + right) * self.gain
                    processed = np.column_stack((mono, mono))
                else:
                    processed = np.column_stack((left * self.gain, right * self.gain))
                processed = _soft_limit(processed)
            else:
                if mode == "left":
                    mono = left * self.gain
                elif mode == "right":
                    mono = right * self.gain
                else:
                    mono = 0.5 * (left + right) * self.gain
                processed = _soft_limit(mono).reshape(frames, 1)

            out_level = 0.0 if self.muted else _rms(processed)
            self._on_levels(l_level, r_level, out_level)

            if self._is_live:
                pcm16 = np.clip(processed * 32767.0, -32768, 32767).astype(np.int16)
                raw_bytes = pcm16.tobytes()
                try:
                    self._frame_queue.put_nowait(raw_bytes)
                except queue.Full:
                    try:
                        self._frame_queue.get_nowait()
                    except queue.Empty:
                        pass
                    try:
                        self._frame_queue.put_nowait(raw_bytes)
                    except queue.Full:
                        pass

        try:
            self._stream = sd.InputStream(
                device=dev.index,
                samplerate=SAMPLE_RATE,
                blocksize=BLOCK_SIZE,
                channels=in_channels,
                dtype="float32",
                callback=audio_callback,
            )
            self._stream.start()
            self._last_callback_ts = time.monotonic()
            self._device_connected = True
            self._unplugged_since_ts = None
            return True
        except Exception as err:
            self._log(f"Failed to open input '{device_name}': {err}")
            self._close_input_stream()
            return False

    def switch_device(self, device_name: str) -> bool:
        self._target_device_name = device_name
        ok = self._open_input_stream(device_name)
        if ok:
            self._log(f"Switched audio input to: {device_name}")
        return ok

    def start_broadcast(
        self,
        ws_url: str,
        token: str,
        device_name: str,
        use_mono: bool = True,
    ) -> Tuple[bool, Optional[str]]:
        missing = check_dependencies()
        if missing:
            return False, f"Missing Python packages: {', '.join(missing)}. Run desk-apps/mac/run.sh to install."

        self.stop_broadcast()

        self._output_channels = 1 if use_mono else 2
        self._target_device_name = device_name
        self._stop_event.clear()
        self._lk_ready.clear()
        self._lk_error = None
        self._is_live = True

        # Drain old queued audio frames
        while not self._frame_queue.empty():
            try:
                self._frame_queue.get_nowait()
            except queue.Empty:
                break

        if not self._open_input_stream(device_name):
            self._is_live = False
            return False, f"Could not open audio input device: {device_name}"

        self._on_status("Connecting to LiveKit...")
        self._lk_thread = threading.Thread(
            target=self._run_livekit_thread,
            args=(ws_url, token),
            daemon=True,
        )
        self._lk_thread.start()

        # Wait up to 15s for LiveKit connect
        self._lk_ready.wait(timeout=15.0)
        if self._lk_error or not self._livekit_connected:
            err = self._lk_error or "Timed out connecting to LiveKit server."
            self.stop_broadcast()
            return False, err

        self._watchdog_thread = threading.Thread(target=self._run_watchdog, daemon=True)
        self._watchdog_thread.start()
        return True, None

    def _run_livekit_thread(self, ws_url: str, token: str) -> None:
        loop = asyncio.new_event_loop()
        self._lk_loop = loop
        asyncio.set_event_loop(loop)
        try:
            loop.run_until_complete(self._livekit_async_main(ws_url, token))
        except Exception as err:
            self._lk_error = str(err)
            self._log(f"LiveKit error: {err}")
        finally:
            self._livekit_connected = False
            self._lk_ready.set()
            try:
                loop.close()
            except Exception:
                pass
            self._lk_loop = None

    async def _livekit_async_main(self, ws_url: str, token: str) -> None:
        room = rtc.Room()
        source = rtc.AudioSource(SAMPLE_RATE, self._output_channels)
        track = rtc.LocalAudioTrack.create_audio_track("vocnix-linein", source)

        @room.on("disconnected")
        def _on_disc(_reason=None):
            self._livekit_connected = False
            if not self._stop_event.is_set():
                self._log("LiveKit room disconnected.")
                self._on_status("Disconnected from LiveKit")

        @room.on("reconnecting")
        def _on_reconnecting():
            self._log("Reconnecting to LiveKit...")
            self._on_status("Reconnecting to LiveKit...")

        @room.on("reconnected")
        def _on_reconnected():
            self._livekit_connected = True
            self._log("Reconnected to LiveKit.")
            self._on_status("LIVE")

        await room.connect(ws_url, token)
        publish_opts = rtc.TrackPublishOptions(
            source=rtc.TrackSource.SOURCE_MICROPHONE,
            dtx=(self._output_channels == 1),
            red=(self._output_channels == 1),
        )
        await room.local_participant.publish_track(track, publish_opts)

        self._livekit_connected = True
        self._lk_ready.set()
        self._log(f"Connected & publishing {'mono' if self._output_channels == 1 else 'stereo'} Opus audio to {ws_url}")
        self._on_status("LIVE")

        silence_bytes = bytes(BLOCK_SIZE * self._output_channels * 2)

        try:
            while not self._stop_event.is_set():
                try:
                    raw_bytes = self._frame_queue.get(timeout=0.04)
                except queue.Empty:
                    # Feed silence while USB adapter is unplugged so LiveKit stays connected
                    raw_bytes = silence_bytes

                frame = rtc.AudioFrame(
                    data=raw_bytes,
                    sample_rate=SAMPLE_RATE,
                    num_channels=self._output_channels,
                    samples_per_channel=BLOCK_SIZE,
                )
                await source.capture_frame(frame)
        finally:
            try:
                await room.disconnect()
            except Exception:
                pass

    def _run_watchdog(self) -> None:
        """Detects USB unplug/disconnect and seamlessly reopens the adapter by name."""
        while not self._stop_event.is_set() and self._is_live:
            time.sleep(WATCHDOG_POLL_SEC)
            if self._stop_event.is_set() or not self._is_live:
                break

            now = time.monotonic()
            stream_inactive = self._stream is None or not getattr(self._stream, "active", False)
            callback_stale = self._device_connected and (now - self._last_callback_ts > CALLBACK_STALE_SEC)

            if stream_inactive or callback_stale:
                if self._device_connected:
                    self._log(f"Audio input lost ('{self._target_device_name}'). Sending silence & waiting for replug...")
                    self._on_status("USB Unplugged — Waiting to resume...")
                    self._on_levels(0.0, 0.0, 0.0)
                    self._close_input_stream()
                    self._unplugged_since_ts = now

                # Poll PortAudio by device name (indices change on replug)
                dev = find_device_by_name(self._target_device_name, refresh=True)
                if dev is not None:
                    if self._open_input_stream(self._target_device_name):
                        self._log(f"Audio input restored: '{dev.name}'! Broadcasting resumed.")
                        self._on_status("LIVE")

    def stop_broadcast(self) -> None:
        was_live = self._is_live
        self._is_live = False
        self._stop_event.set()
        self._livekit_connected = False

        if self._lk_thread and self._lk_thread.is_alive():
            self._lk_thread.join(timeout=3.0)
        self._lk_thread = None

        if self._watchdog_thread and self._watchdog_thread.is_alive():
            self._watchdog_thread.join(timeout=2.0)
        self._watchdog_thread = None

        self._unplugged_since_ts = None

        if not self._running_monitor:
            self._close_input_stream()
            self._on_levels(0.0, 0.0, 0.0)

        if was_live:
            self._on_status("Idle")
            self._log("Broadcast stopped.")
