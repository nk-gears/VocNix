"""Simple cross-platform Tkinter desktop UI for VocNix Line-In Booth (macOS & Windows)."""

from __future__ import annotations

import json
import queue
import sys
import threading
import time
import tkinter as tk
from datetime import datetime
from pathlib import Path
from tkinter import messagebox, scrolledtext, ttk
from typing import Dict, List, Optional

from core.audio_engine import (
    AudioInputDevice,
    LineInAudioEngine,
    check_dependencies,
    list_input_devices,
)
from core.vocnix_client import (
    TranslatorChannel,
    TranslatorSessionInfo,
    VocNixApiError,
    VocNixClient,
    mint_direct_livekit_jwt,
    parse_translator_input,
)

CONFIG_PATH = Path.home() / ".vocnix_booth.json"
HEARTBEAT_INTERVAL_SEC = 15.0

BG = "#020617"
CARD = "#0f172a"
BORDER = "#1e293b"
TEXT = "#f8fafc"
MUTED = "#94a3b8"
EMERALD = "#10b981"
EMERALD_DARK = "#064e3b"
AMBER = "#f59e0b"
RED = "#ef4444"


def load_prefs() -> Dict:
    try:
        if CONFIG_PATH.exists():
            return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    except Exception:
        pass
    return {}


def save_prefs(prefs: Dict) -> None:
    """Persist ONLY non-secret preferences — never save passwords, API secrets, or tokens."""
    safe = {
        "server_url": prefs.get("server_url", "https://vocnix.site"),
        "translator_input": prefs.get("translator_input", ""),
        "translator_name": prefs.get("translator_name", "Line-In Booth"),
        "device_name": prefs.get("device_name", ""),
        "channel_mode": prefs.get("channel_mode", "mix"),
        "gain_pct": prefs.get("gain_pct", 100),
        "connection_mode": prefs.get("connection_mode", "vocnix"),
        "direct_ws_url": prefs.get("direct_ws_url", ""),
        "direct_auth_mode": prefs.get("direct_auth_mode", "keys"),
        "direct_api_key": prefs.get("direct_api_key", ""),
        "direct_room_name": prefs.get("direct_room_name", ""),
        "direct_use_mono": bool(prefs.get("direct_use_mono", True)),
    }
    try:
        CONFIG_PATH.write_text(json.dumps(safe, indent=2), encoding="utf-8")
    except Exception:
        pass


class VocNixBoothApp:
    def __init__(self, root: tk.Tk):
        self.root = root
        self.root.title("VocNix Booth — Line-In Translator")
        self.root.geometry("640x720")
        self.root.minsize(560, 620)
        self.root.configure(bg=BG)

        self.prefs = load_prefs()
        self.client = VocNixClient(self.prefs.get("server_url", "https://vocnix.site"))
        self.engine = LineInAudioEngine(
            on_log=self._thread_log,
            on_status=self._thread_status,
            on_levels=self._thread_levels,
        )

        # Runtime state
        self.devices: List[AudioInputDevice] = []
        self.channels: List[TranslatorChannel] = []
        self.resolved_room_token: Optional[str] = None
        self.session_info: Optional[TranslatorSessionInfo] = None
        self.broadcast_started_ts: Optional[float] = None
        self._heartbeat_stop = threading.Event()
        self._heartbeat_thread: Optional[threading.Thread] = None
        self._ui_queue: "queue.Queue[tuple]" = queue.Queue()
        self._levels = (0.0, 0.0, 0.0)
        self._status_text = "Idle"
        self._monitoring = False

        # Tk Variables
        self.server_var = tk.StringVar(value=self.prefs.get("server_url", "https://vocnix.site"))
        self.input_var = tk.StringVar(value=self.prefs.get("translator_input", ""))
        self.password_var = tk.StringVar(value="")
        self.show_pw_var = tk.BooleanVar(value=False)
        self.name_var = tk.StringVar(value=self.prefs.get("translator_name", "Line-In Booth"))
        self.lang_var = tk.StringVar(value="")
        self.device_var = tk.StringVar(value="")
        self.channel_var = tk.StringVar(value=self.prefs.get("channel_mode", "mix"))
        self.gain_var = tk.DoubleVar(value=float(self.prefs.get("gain_pct", 100)))

        # Connection Mode & Standalone Direct LiveKit Settings (secrets kept in memory only)
        self.conn_mode_var = tk.StringVar(value=self.prefs.get("connection_mode", "vocnix"))
        self.direct_ws_url_var = tk.StringVar(value=self.prefs.get("direct_ws_url", ""))
        self.direct_auth_mode_var = tk.StringVar(value=self.prefs.get("direct_auth_mode", "keys"))
        self.direct_api_key_var = tk.StringVar(value=self.prefs.get("direct_api_key", ""))
        self.direct_api_secret_var = tk.StringVar(value="")
        self.direct_room_var = tk.StringVar(value=self.prefs.get("direct_room_name", ""))
        self.direct_token_var = tk.StringVar(value="")
        self.direct_mono_var = tk.BooleanVar(value=bool(self.prefs.get("direct_use_mono", True)))

        self._setup_styles()
        self._build_ui()
        self._refresh_devices(select_saved=True)

        missing = check_dependencies()
        if missing:
            self._append_log(
                f"Missing dependencies: {', '.join(missing)}. Run desk-apps/mac/run.sh to install."
            )
            self._set_status_badge("Missing deps", RED)

        self.root.protocol("WM_DELETE_WINDOW", self._on_close)
        self.root.after(80, self._ui_tick)

    def _setup_styles(self) -> None:
        style = ttk.Style()
        try:
            style.theme_use("clam")
        except Exception:
            pass
        style.configure("TCombobox", fieldbackground="#020617", background=CARD, foreground=TEXT)
        style.configure("Horizontal.TScale", background=CARD, troughcolor=BORDER)

    def _build_ui(self) -> None:
        is_mac = sys.platform == "darwin"
        btn_dark_fg = "#0f172a" if is_mac else TEXT
        outer = tk.Frame(self.root, bg=BG, padx=14, pady=10)
        outer.pack(fill="both", expand=True)

        # Header
        hdr = tk.Frame(outer, bg=BG)
        hdr.pack(fill="x", pady=(0, 8))
        tk.Label(
            hdr,
            text="VocNix Booth",
            bg=BG,
            fg=TEXT,
            font=("Helvetica", 17, "bold"),
        ).pack(side="left")
        tk.Label(
            hdr,
            text="  LINE-IN DIRECT PUBLISHER",
            bg=BG,
            fg=EMERALD,
            font=("Helvetica", 10, "bold"),
        ).pack(side="left", pady=(3, 0))

        self.status_badge = tk.Label(
            hdr,
            text="  IDLE  ",
            bg=BORDER,
            fg=MUTED,
            font=("Helvetica", 10, "bold"),
            padx=8,
            pady=3,
        )
        self.status_badge.pack(side="right")

        self.settings_btn = tk.Button(
            hdr,
            text="⚙ Settings",
            command=self._open_settings_modal,
            bg=BORDER,
            fg=btn_dark_fg,
            highlightbackground=BG,
            relief="flat",
            font=("Helvetica", 10, "bold"),
            padx=10,
            pady=3,
            cursor="hand2",
        )
        self.settings_btn.pack(side="right", padx=(0, 8))

        # Pin Broadcast Controls to the BOTTOM so Start/Mute/Stop are ALWAYS visible at any window size
        ctrl = tk.Frame(outer, bg=BG, pady=8)
        ctrl.pack(side="bottom", fill="x")

        self.start_btn = tk.Button(
            ctrl,
            text="●  Start Broadcast",
            command=self._on_start_clicked,
            bg=EMERALD,
            fg="#020617",
            activebackground="#059669",
            highlightbackground=BG,
            relief="flat",
            font=("Helvetica", 12, "bold"),
            padx=18,
            pady=8,
            cursor="hand2",
        )
        self.start_btn.pack(side="left", fill="x", expand=True, padx=(0, 8))

        self.mute_btn = tk.Button(
            ctrl,
            text="Mute",
            command=self._on_mute_clicked,
            state="disabled",
            bg=BORDER,
            fg=btn_dark_fg,
            highlightbackground=BG,
            relief="flat",
            font=("Helvetica", 11, "bold"),
            padx=14,
            pady=8,
            cursor="hand2",
        )
        self.mute_btn.pack(side="left", padx=(0, 8))

        self.stop_btn = tk.Button(
            ctrl,
            text="■  Stop",
            command=self._on_stop_clicked,
            state="disabled",
            bg="#7f1d1d",
            fg="#991b1b" if is_mac else TEXT,
            activebackground=RED,
            highlightbackground=BG,
            relief="flat",
            font=("Helvetica", 11, "bold"),
            padx=16,
            pady=8,
            cursor="hand2",
        )
        self.stop_btn.pack(side="left")

        # Card 1: Event & Translator Credentials
        c1 = self._card(outer, "1. Event & Translator Access")
        self._labeled_entry(c1, "Server URL", self.server_var)
        self._labeled_entry(
            c1,
            "Translator Portal URL / Room URL / Token",
            self.input_var,
        )

        pw_row = tk.Frame(c1, bg=CARD)
        pw_row.pack(fill="x", pady=(2, 1))
        tk.Label(pw_row, text="Event Translator Password (never saved)", bg=CARD, fg=MUTED, font=("Helvetica", 10)).pack(
            side="left"
        )
        tk.Checkbutton(
            pw_row,
            text="Show",
            variable=self.show_pw_var,
            command=self._toggle_pw,
            bg=CARD,
            fg=MUTED,
            selectcolor=BG,
            activebackground=CARD,
            activeforeground=TEXT,
            font=("Helvetica", 9),
        ).pack(side="right")
        self.pw_entry = tk.Entry(
            c1,
            textvariable=self.password_var,
            show="•",
            bg=BG,
            fg=TEXT,
            insertbackground=TEXT,
            relief="flat",
            highlightthickness=1,
            highlightbackground=BORDER,
            highlightcolor=EMERALD,
            font=("Menlo", 11),
        )
        self.pw_entry.pack(fill="x", ipady=4, pady=(0, 5))

        name_unlock_row = tk.Frame(c1, bg=CARD)
        name_unlock_row.pack(fill="x", pady=(0, 4))
        name_col = tk.Frame(name_unlock_row, bg=CARD)
        name_col.pack(side="left", fill="x", expand=True, padx=(0, 8))
        tk.Label(name_col, text="Translator / Booth Name", bg=CARD, fg=MUTED, font=("Helvetica", 10)).pack(anchor="w")
        tk.Entry(
            name_col,
            textvariable=self.name_var,
            bg=BG,
            fg=TEXT,
            insertbackground=TEXT,
            relief="flat",
            highlightthickness=1,
            highlightbackground=BORDER,
            highlightcolor=EMERALD,
            font=("Helvetica", 11),
        ).pack(fill="x", ipady=3)

        self.unlock_btn = tk.Button(
            name_unlock_row,
            text="Load Event Languages",
            command=self._on_unlock_clicked,
            bg=AMBER,
            fg="#020617",
            activebackground="#d97706",
            highlightbackground=CARD,
            relief="flat",
            font=("Helvetica", 10, "bold"),
            padx=12,
            pady=5,
            cursor="hand2",
        )
        self.unlock_btn.pack(side="right", anchor="s")

        tk.Label(c1, text="Language Channel (populated after unlocking portal link)", bg=CARD, fg=MUTED, font=("Helvetica", 10)).pack(
            anchor="w"
        )
        self.lang_combo = ttk.Combobox(c1, textvariable=self.lang_var, state="readonly")
        self.lang_combo.pack(fill="x", ipady=2, pady=(2, 1))
        self.unlock_status_label = tk.Label(
            c1,
            text="",
            bg=CARD,
            fg=MUTED,
            font=("Helvetica", 9),
            anchor="w",
            justify="left",
            wraplength=560,
        )
        self.unlock_status_label.pack(fill="x", pady=(1, 0))
        self.mode_notice_label = tk.Label(
            c1,
            text="",
            bg=CARD,
            fg=AMBER,
            font=("Helvetica", 9, "bold"),
            anchor="w",
            justify="left",
            wraplength=560,
        )
        self.mode_notice_label.pack(fill="x", pady=(2, 0))
        self._refresh_mode_notice()

        # Card 2: Audio Interface / Line-In
        c2 = self._card(outer, "2. Line-In / USB Audio Interface")

        dev_row = tk.Frame(c2, bg=CARD)
        dev_row.pack(fill="x", pady=(0, 4))
        self.device_combo = ttk.Combobox(dev_row, textvariable=self.device_var, state="readonly")
        self.device_combo.pack(side="left", fill="x", expand=True, padx=(0, 8), ipady=2)
        self.device_combo.bind("<<ComboboxSelected>>", self._on_device_changed)

        tk.Button(
            dev_row,
            text="Refresh",
            command=lambda: self._refresh_devices(select_saved=False),
            bg=BORDER,
            fg=btn_dark_fg,
            highlightbackground=CARD,
            relief="flat",
            font=("Helvetica", 10),
            padx=10,
            pady=3,
            cursor="hand2",
        ).pack(side="right")

        ch_row = tk.Frame(c2, bg=CARD)
        ch_row.pack(fill="x", pady=(2, 6))
        tk.Label(ch_row, text="Channel:", bg=CARD, fg=MUTED, font=("Helvetica", 10)).pack(side="left", padx=(0, 8))
        for label, value in [
            ("L+R Mix (Mono)", "mix"),
            ("Left (Ch 1)", "left"),
            ("Right (Ch 2)", "right"),
            ("Stereo", "stereo"),
        ]:
            tk.Radiobutton(
                ch_row,
                text=label,
                variable=self.channel_var,
                value=value,
                command=self._on_channel_changed,
                bg=CARD,
                fg=TEXT,
                selectcolor=BG,
                activebackground=CARD,
                activeforeground=EMERALD,
                font=("Helvetica", 10),
            ).pack(side="left", padx=(0, 8))

        gain_hdr = tk.Frame(c2, bg=CARD)
        gain_hdr.pack(fill="x")
        tk.Label(gain_hdr, text="Input Gain Boost (with soft limiter)", bg=CARD, fg=MUTED, font=("Helvetica", 10)).pack(
            side="left"
        )
        self.gain_label = tk.Label(
            gain_hdr,
            text=f"{int(self.gain_var.get())}%",
            bg=CARD,
            fg=EMERALD,
            font=("Menlo", 11, "bold"),
        )
        self.gain_label.pack(side="right")

        tk.Scale(
            c2,
            from_=0,
            to=400,
            resolution=5,
            orient="horizontal",
            variable=self.gain_var,
            command=self._on_gain_changed,
            bg=CARD,
            fg=TEXT,
            troughcolor=BORDER,
            activebackground=EMERALD,
            highlightthickness=0,
            showvalue=False,
        ).pack(fill="x", pady=(0, 6))

        # VU Meters (L / R / Out)
        self.meter_canvas = tk.Canvas(c2, height=58, bg=BG, highlightthickness=1, highlightbackground=BORDER)
        self.meter_canvas.pack(fill="x", pady=(0, 5))

        soundcheck_row = tk.Frame(c2, bg=CARD)
        soundcheck_row.pack(fill="x")
        self.monitor_btn = tk.Button(
            soundcheck_row,
            text="Start Soundcheck Meter",
            command=self._toggle_monitor,
            bg=BORDER,
            fg=btn_dark_fg,
            highlightbackground=CARD,
            relief="flat",
            font=("Helvetica", 10, "bold"),
            padx=10,
            pady=3,
            cursor="hand2",
        )
        self.monitor_btn.pack(side="left")
        tk.Label(
            soundcheck_row,
            text="USB unplug/replug auto-resumes by device name",
            bg=CARD,
            fg=MUTED,
            font=("Helvetica", 9),
        ).pack(side="right")

        # Activity Log (fills remaining space cleanly above pinned Start/Mute/Stop bar)
        log_card = self._card(outer, "Activity Log", expand=True)
        self.log_box = scrolledtext.ScrolledText(
            log_card,
            height=5,
            bg=BG,
            fg="#cbd5e1",
            insertbackground=TEXT,
            relief="flat",
            font=("Menlo", 10),
            state="disabled",
        )
        self.log_box.pack(fill="both", expand=True)

    def _card(self, parent: tk.Widget, title: str, expand: bool = False) -> tk.Frame:
        wrap = tk.Frame(parent, bg=CARD, highlightthickness=1, highlightbackground=BORDER, padx=12, pady=10)
        wrap.pack(fill="both" if expand else "x", expand=expand, pady=(0, 10))
        tk.Label(wrap, text=title, bg=CARD, fg=TEXT, font=("Helvetica", 11, "bold")).pack(anchor="w", pady=(0, 6))
        return wrap

    def _labeled_entry(self, parent: tk.Widget, label: str, var: tk.StringVar) -> tk.Entry:
        tk.Label(parent, text=label, bg=CARD, fg=MUTED, font=("Helvetica", 10)).pack(anchor="w")
        entry = tk.Entry(
            parent,
            textvariable=var,
            bg=BG,
            fg=TEXT,
            insertbackground=TEXT,
            relief="flat",
            highlightthickness=1,
            highlightbackground=BORDER,
            highlightcolor=EMERALD,
            font=("Menlo", 11),
        )
        entry.pack(fill="x", ipady=5, pady=(2, 6))
        return entry

    def _toggle_pw(self) -> None:
        self.pw_entry.configure(show="" if self.show_pw_var.get() else "•")

    def _append_log(self, message: str) -> None:
        ts = datetime.now().strftime("%H:%M:%S")
        self.log_box.configure(state="normal")
        self.log_box.insert("end", f"[{ts}] {message}\n")
        self.log_box.see("end")
        self.log_box.configure(state="disabled")

    def _thread_log(self, message: str) -> None:
        self._ui_queue.put(("log", str(message)))

    def _thread_status(self, status: str) -> None:
        self._status_text = status

    def _thread_levels(self, left: float, right: float, out: float) -> None:
        self._levels = (left, right, out)

    def _set_status_badge(self, text: str, color: str) -> None:
        fg = "#020617" if color in (EMERALD, AMBER) else TEXT
        self.status_badge.configure(text=f"  {text}  ", bg=color, fg=fg)

    def _refresh_devices(self, select_saved: bool = False) -> None:
        self.devices = list_input_devices(refresh=True)
        labels = [d.label for d in self.devices]
        self.device_combo["values"] = labels
        if not labels:
            self.device_var.set("")
            self._append_log("No audio input devices found.")
            return

        saved_name = self.prefs.get("device_name", "")
        chosen_idx = 0
        if select_saved and saved_name:
            for i, d in enumerate(self.devices):
                if d.name == saved_name or saved_name.lower() in d.name.lower():
                    chosen_idx = i
                    break
        self.device_var.set(labels[chosen_idx])
        self._append_log(f"Found {len(labels)} audio input device(s).")

    def _selected_device_name(self) -> str:
        label = self.device_var.get()
        for d in self.devices:
            if d.label == label:
                return d.name
        return label

    def _on_device_changed(self, _evt=None) -> None:
        name = self._selected_device_name()
        if not name:
            return
        if self._monitoring or self.engine.is_live():
            self.engine.switch_device(name)

    def _on_channel_changed(self) -> None:
        self.engine.channel_mode = self.channel_var.get()

    def _on_gain_changed(self, val: str) -> None:
        pct = float(val)
        self.engine.gain = pct / 100.0
        self.gain_label.configure(text=f"{int(pct)}%")

    def _toggle_monitor(self) -> None:
        if self._monitoring:
            self._monitoring = False
            self.engine.stop_monitor()
            self.monitor_btn.configure(text="Start Soundcheck Meter")
            return
        dev_name = self._selected_device_name()
        if not dev_name:
            messagebox.showwarning("Audio Device", "Please select an audio input device first.")
            return
        self.engine.channel_mode = self.channel_var.get()
        self.engine.gain = float(self.gain_var.get()) / 100.0
        if self.engine.start_monitor(dev_name):
            self._monitoring = True
            self.monitor_btn.configure(text="Stop Soundcheck Meter")
        else:
            messagebox.showerror("Audio Device", f"Could not open '{dev_name}'. Check macOS Microphone permission.")

    def _save_current_prefs(self) -> None:
        save_prefs(
            {
                "server_url": self.server_var.get().strip() or "https://vocnix.site",
                "translator_input": self.input_var.get().strip(),
                "translator_name": self.name_var.get().strip() or "Line-In Booth",
                "device_name": self._selected_device_name(),
                "channel_mode": self.channel_var.get(),
                "gain_pct": int(self.gain_var.get()),
                "connection_mode": self.conn_mode_var.get(),
                "direct_ws_url": self.direct_ws_url_var.get().strip(),
                "direct_auth_mode": self.direct_auth_mode_var.get(),
                "direct_api_key": self.direct_api_key_var.get().strip(),
                "direct_room_name": self.direct_room_var.get().strip(),
                "direct_use_mono": self.direct_mono_var.get(),
            }
        )

    def _refresh_mode_notice(self) -> None:
        if not hasattr(self, "mode_notice_label"):
            return
        if self.conn_mode_var.get() == "direct":
            ws = self.direct_ws_url_var.get().strip() or "(URL not set)"
            room = self.direct_room_var.get().strip()
            detail = f" → room '{room}'" if (self.direct_auth_mode_var.get() == "keys" and room) else " (JWT token)"
            self.mode_notice_label.configure(
                text=f"Mode: Direct LiveKit ({ws}{detail}) — Click Start Broadcast directly.",
                fg=AMBER,
            )
        else:
            self.mode_notice_label.configure(text="", fg=MUTED)

    def _open_settings_modal(self) -> None:
        is_mac = sys.platform == "darwin"
        btn_dark_fg = "#0f172a" if is_mac else TEXT
        win = tk.Toplevel(self.root)
        win.title("Connection Settings — VocNix Booth")
        win.geometry("500x470")
        win.configure(bg=BG)
        win.transient(self.root)
        win.grab_set()

        wrap = tk.Frame(win, bg=CARD, padx=16, pady=14, highlightthickness=1, highlightbackground=BORDER)
        wrap.pack(fill="both", expand=True, padx=12, pady=12)

        tk.Label(wrap, text="Connection Mode", bg=CARD, fg=TEXT, font=("Helvetica", 13, "bold")).pack(anchor="w")
        tk.Label(
            wrap,
            text="Use VocNix normally, or publish straight to any third-party LiveKit server.",
            bg=CARD,
            fg=MUTED,
            font=("Helvetica", 9),
        ).pack(anchor="w", pady=(0, 8))

        mode_row = tk.Frame(wrap, bg=CARD)
        mode_row.pack(fill="x", pady=(0, 10))
        tk.Radiobutton(
            mode_row,
            text="VocNix Server (Default)",
            variable=self.conn_mode_var,
            value="vocnix",
            bg=CARD,
            fg=TEXT,
            selectcolor=BG,
            activebackground=CARD,
            font=("Helvetica", 10, "bold"),
        ).pack(side="left", padx=(0, 14))
        tk.Radiobutton(
            mode_row,
            text="Direct LiveKit (Standalone)",
            variable=self.conn_mode_var,
            value="direct",
            bg=CARD,
            fg=AMBER,
            selectcolor=BG,
            activebackground=CARD,
            font=("Helvetica", 10, "bold"),
        ).pack(side="left")

        direct_box = tk.LabelFrame(
            wrap,
            text=" Direct LiveKit Server Settings ",
            bg=CARD,
            fg=AMBER,
            font=("Helvetica", 10, "bold"),
            padx=10,
            pady=8,
            highlightthickness=0,
        )
        direct_box.pack(fill="both", expand=True, pady=(0, 10))

        self._labeled_entry(direct_box, "LiveKit WebSocket URL (wss://...)", self.direct_ws_url_var)

        auth_row = tk.Frame(direct_box, bg=CARD)
        auth_row.pack(fill="x", pady=(2, 6))
        tk.Radiobutton(
            auth_row,
            text="API Key + Secret + Room",
            variable=self.direct_auth_mode_var,
            value="keys",
            bg=CARD,
            fg=TEXT,
            selectcolor=BG,
            activebackground=CARD,
            font=("Helvetica", 9),
        ).pack(side="left", padx=(0, 12))
        tk.Radiobutton(
            auth_row,
            text="Pre-generated JWT Token",
            variable=self.direct_auth_mode_var,
            value="token",
            bg=CARD,
            fg=TEXT,
            selectcolor=BG,
            activebackground=CARD,
            font=("Helvetica", 9),
        ).pack(side="left")

        keys_frame = tk.Frame(direct_box, bg=CARD)
        token_frame = tk.Frame(direct_box, bg=CARD)

        self._labeled_entry(keys_frame, "Room Name", self.direct_room_var)
        self._labeled_entry(keys_frame, "API Key", self.direct_api_key_var)
        tk.Label(keys_frame, text="API Secret (kept in memory only, never saved)", bg=CARD, fg=MUTED, font=("Helvetica", 10)).pack(
            anchor="w"
        )
        tk.Entry(
            keys_frame,
            textvariable=self.direct_api_secret_var,
            show="•",
            bg=BG,
            fg=TEXT,
            insertbackground=TEXT,
            relief="flat",
            highlightthickness=1,
            highlightbackground=BORDER,
            highlightcolor=EMERALD,
            font=("Menlo", 11),
        ).pack(fill="x", ipady=4, pady=(2, 4))

        tk.Label(token_frame, text="LiveKit Publisher JWT Token (never saved)", bg=CARD, fg=MUTED, font=("Helvetica", 10)).pack(
            anchor="w"
        )
        tk.Entry(
            token_frame,
            textvariable=self.direct_token_var,
            show="•",
            bg=BG,
            fg=TEXT,
            insertbackground=TEXT,
            relief="flat",
            highlightthickness=1,
            highlightbackground=BORDER,
            highlightcolor=EMERALD,
            font=("Menlo", 11),
        ).pack(fill="x", ipady=4, pady=(2, 4))

        def sync_auth_frames(*_args):
            if self.direct_auth_mode_var.get() == "token":
                keys_frame.pack_forget()
                token_frame.pack(fill="x")
            else:
                token_frame.pack_forget()
                keys_frame.pack(fill="x")

        self.direct_auth_mode_var.trace_add("write", sync_auth_frames)
        sync_auth_frames()

        tk.Checkbutton(
            direct_box,
            text="Publish Mono Audio (recommended for speech / low bandwidth)",
            variable=self.direct_mono_var,
            bg=CARD,
            fg=TEXT,
            selectcolor=BG,
            activebackground=CARD,
            font=("Helvetica", 9),
        ).pack(anchor="w", pady=(6, 0))

        btn_row = tk.Frame(wrap, bg=CARD)
        btn_row.pack(fill="x")

        def save_and_close():
            self._save_current_prefs()
            self._refresh_mode_notice()
            mode_label = "Direct LiveKit" if self.conn_mode_var.get() == "direct" else "VocNix Server"
            self._append_log(f"Settings saved — Connection Mode: {mode_label}.")
            win.destroy()

        tk.Button(
            btn_row,
            text="Cancel",
            command=win.destroy,
            bg=BORDER,
            fg=btn_dark_fg,
            highlightbackground=CARD,
            relief="flat",
            font=("Helvetica", 10, "bold"),
            padx=14,
            pady=6,
            cursor="hand2",
        ).pack(side="right", padx=(8, 0))
        tk.Button(
            btn_row,
            text="Save Settings",
            command=save_and_close,
            bg=EMERALD,
            fg="#020617",
            highlightbackground=CARD,
            relief="flat",
            font=("Helvetica", 10, "bold"),
            padx=14,
            pady=6,
            cursor="hand2",
        ).pack(side="right")

    def _on_unlock_clicked(self) -> None:
        raw_input = self.input_var.get().strip()
        password = self.password_var.get().strip()
        if not raw_input:
            messagebox.showwarning("Missing Link", "Paste your Translator Portal URL, Room URL, or Token.")
            return

        kind, value, detected_base = parse_translator_input(raw_input)
        if detected_base:
            self.server_var.set(detected_base)
        self.client.set_base_url(self.server_var.get())
        self._save_current_prefs()

        if kind == "room_token":
            self.resolved_room_token = value
            self.channels = []
            self.lang_combo["values"] = []
            self.lang_var.set("Direct room token loaded")
            self._append_log("Direct room token recognized. Ready to Start Broadcast.")
            return

        if not password:
            messagebox.showwarning("Password Required", "Enter the event translator password to unlock languages.")
            return

        self.unlock_btn.configure(state="disabled", text="Unlocking...")
        self.unlock_status_label.configure(text="Contacting server & verifying password...", fg=AMBER)

        def worker():
            try:
                channels = self.client.unlock_event_portal(value, password)
                self._ui_queue.put(("unlock_ok", channels))
            except VocNixApiError as err:
                msg = str(err)
                self._ui_queue.put(("unlock_err", msg))
            except Exception as err:
                msg = str(err)
                self._ui_queue.put(("unlock_err", msg))

        threading.Thread(target=worker, daemon=True).start()

    def _on_unlock_success(self, channels: List[TranslatorChannel]) -> None:
        self.unlock_btn.configure(state="normal", text="Load Event Languages")
        self.channels = channels
        labels = [c.display_label for c in channels]
        self.lang_combo["values"] = labels
        if labels:
            self.lang_var.set(labels[0])
            names = ", ".join(c.language_name for c in channels)
            self.unlock_status_label.configure(
                text=f"Unlocked {len(labels)} language channel(s): {names}",
                fg=EMERALD,
            )
            self._append_log(f"Unlocked event! {len(labels)} language channel(s): {names}")
        else:
            self.lang_var.set("")
            self.unlock_status_label.configure(
                text="Event unlocked, but no language rooms are configured yet.",
                fg=AMBER,
            )
            self._append_log("Event unlocked, but no language rooms are configured yet.")

    def _on_unlock_error(self, msg: str) -> None:
        self.unlock_btn.configure(state="normal", text="Load Event Languages")
        self.unlock_status_label.configure(text=f"Error: {msg}", fg=RED)
        self._append_log(f"Unlock failed: {msg}")
        messagebox.showerror("Unlock Failed", msg)

    def _resolve_target_room_token(self) -> Optional[str]:
        selected_label = self.lang_var.get()
        for ch in self.channels:
            if ch.display_label == selected_label:
                return ch.secure_room_token
        if self.resolved_room_token:
            return self.resolved_room_token

        kind, value, detected_base = parse_translator_input(self.input_var.get().strip())
        if detected_base:
            self.server_var.set(detected_base)
        if kind == "room_token":
            return value
        return None

    def _on_start_clicked(self) -> None:
        missing = check_dependencies()
        if missing:
            messagebox.showerror(
                "Missing Packages",
                f"Missing: {', '.join(missing)}.\n\nRun ./desk-apps/mac/run.sh to install automatically.",
            )
            return

        dev_name = self._selected_device_name()
        if not dev_name:
            messagebox.showwarning("Audio Device", "Please select a Line-In or USB audio device.")
            return

        translator_name = self.name_var.get().strip() or "Line-In Booth"
        self._save_current_prefs()

        # STANDALONE DIRECT LIVEKIT MODE (works with any third-party LiveKit server)
        if self.conn_mode_var.get() == "direct":
            ws_url = self.direct_ws_url_var.get().strip()
            if not ws_url or not (ws_url.startswith("ws://") or ws_url.startswith("wss://")):
                messagebox.showwarning(
                    "LiveKit URL Required",
                    "Open ⚙ Settings and enter a valid ws:// or wss:// LiveKit server URL.",
                )
                return
            auth_mode = self.direct_auth_mode_var.get()
            use_mono = bool(self.direct_mono_var.get())
            try:
                if auth_mode == "token":
                    lk_token = self.direct_token_var.get().strip()
                    if not lk_token:
                        messagebox.showwarning("Token Required", "Open ⚙ Settings and paste a LiveKit JWT token.")
                        return
                    room_name = "direct-room"
                else:
                    room_name = self.direct_room_var.get().strip()
                    lk_token = mint_direct_livekit_jwt(
                        api_key=self.direct_api_key_var.get().strip(),
                        api_secret=self.direct_api_secret_var.get().strip(),
                        room_name=room_name,
                        display_name=translator_name,
                    )
            except VocNixApiError as err:
                messagebox.showwarning("Direct LiveKit Settings", str(err))
                return

            self.start_btn.configure(state="disabled", text="Connecting...")
            self.engine.channel_mode = self.channel_var.get()
            self.engine.gain = float(self.gain_var.get()) / 100.0
            self.engine.muted = False

            def direct_worker():
                try:
                    self._thread_log(
                        f"Direct LiveKit connecting to {ws_url} ({'Mono' if use_mono else 'Stereo'})..."
                    )
                    ok, err = self.engine.start_broadcast(
                        ws_url=ws_url,
                        token=lk_token,
                        device_name=dev_name,
                        use_mono=use_mono,
                    )
                    if not ok:
                        self._ui_queue.put(("start_err", err or "Direct LiveKit connection failed"))
                        return
                    direct_sess = TranslatorSessionInfo(
                        token=lk_token,
                        ws_url=ws_url,
                        session_id="",
                        room_id="",
                        livekit_room_name=room_name,
                        language_name="Direct",
                        language_code="",
                        event_title="Direct LiveKit",
                        use_mono=use_mono,
                    )
                    self._ui_queue.put(("start_ok", direct_sess))
                except Exception as err:
                    msg = str(err)
                    self._ui_queue.put(("start_err", msg))

            threading.Thread(target=direct_worker, daemon=True).start()
            return

        room_token = self._resolve_target_room_token()
        if not room_token:
            messagebox.showwarning(
                "Select Language",
                "Click 'Load Event Languages' and choose your language first (or paste a direct room URL/token).",
            )
            return

        password = self.password_var.get().strip()
        self.client.set_base_url(self.server_var.get())

        self.start_btn.configure(state="disabled", text="Connecting...")
        self.engine.channel_mode = self.channel_var.get()
        self.engine.gain = float(self.gain_var.get()) / 100.0
        self.engine.muted = False

        def worker():
            try:
                sess = self.client.mint_translator_token(room_token, password, translator_name)
                self._thread_log(
                    f"Authenticated '{sess.event_title}' — {sess.language_name} "
                    f"({'Mono' if sess.use_mono else 'Stereo'})"
                )
                ok, err = self.engine.start_broadcast(
                    ws_url=sess.ws_url,
                    token=sess.token,
                    device_name=dev_name,
                    use_mono=sess.use_mono,
                )
                if not ok:
                    try:
                        self.client.stop_session(sess.session_id)
                    except Exception:
                        pass
                    self._ui_queue.put(("start_err", err or "Broadcast failed"))
                    return
                self._ui_queue.put(("start_ok", sess))
            except Exception as err:
                msg = str(err)
                self._ui_queue.put(("start_err", msg))

        threading.Thread(target=worker, daemon=True).start()

    def _on_start_success(self, sess: TranslatorSessionInfo) -> None:
        self.session_info = sess
        self.broadcast_started_ts = time.monotonic()
        self.start_btn.configure(state="disabled", text="●  Broadcasting")
        self.mute_btn.configure(state="normal", text="Mute")
        self.stop_btn.configure(state="normal")
        if sess.session_id:
            self._start_heartbeat_loop(sess.session_id)

    def _on_start_failed(self, msg: str) -> None:
        self.start_btn.configure(state="normal", text="●  Start Broadcast")
        self._append_log(f"Start failed: {msg}")
        self._set_status_badge("ERROR", RED)
        messagebox.showerror("Broadcast Failed", msg)

    def _start_heartbeat_loop(self, session_id: str) -> None:
        self._heartbeat_stop.clear()

        def loop():
            paused_notified = False
            while not self._heartbeat_stop.wait(HEARTBEAT_INTERVAL_SEC):
                if self.engine.should_send_heartbeat():
                    paused_notified = False
                    try:
                        self.client.send_heartbeat(session_id)
                    except Exception as err:
                        self._thread_log(f"Heartbeat warning: {err}")
                elif not paused_notified:
                    paused_notified = True
                    self._thread_log("Heartbeat paused (USB unplugged ≥ 5 min or disconnected) — room will auto-idle.")

        self._heartbeat_thread = threading.Thread(target=loop, daemon=True)
        self._heartbeat_thread.start()

    def _on_mute_clicked(self) -> None:
        next_muted = not self.engine.muted
        self.engine.muted = next_muted
        self.mute_btn.configure(
            text="Unmute" if next_muted else "Mute",
            bg=AMBER if next_muted else BORDER,
            fg="#020617" if (next_muted or sys.platform == "darwin") else TEXT,
        )
        self._append_log("Audio muted (sending silence)." if next_muted else "Audio unmuted.")

    def _on_stop_clicked(self) -> None:
        self._stop_all()

    def _stop_all(self) -> None:
        self._heartbeat_stop.set()
        self.engine.stop_broadcast()
        sess = self.session_info
        self.session_info = None
        self.broadcast_started_ts = None

        if sess and sess.session_id:
            def stop_api():
                try:
                    self.client.stop_session(sess.session_id)
                except Exception:
                    pass
            threading.Thread(target=stop_api, daemon=True).start()

        self.start_btn.configure(state="normal", text="●  Start Broadcast")
        self.mute_btn.configure(
            state="disabled",
            text="Mute",
            bg=BORDER,
            fg="#0f172a" if sys.platform == "darwin" else TEXT,
        )
        self.stop_btn.configure(state="disabled")
        self._status_text = "Idle"

    def _ui_tick(self) -> None:
        # Drain thread-safe UI events from background workers (avoids macOS Tk thread bugs)
        while True:
            try:
                kind, payload = self._ui_queue.get_nowait()
            except queue.Empty:
                break
            if kind == "log":
                self._append_log(payload)
            elif kind == "unlock_ok":
                self._on_unlock_success(payload)
            elif kind == "unlock_err":
                self._on_unlock_error(payload)
            elif kind == "start_ok":
                self._on_start_success(payload)
            elif kind == "start_err":
                self._on_start_failed(payload)

        # Update status badge + elapsed timer
        if self.engine.is_live():
            if not self.engine.is_device_connected():
                self._set_status_badge("USB UNPLUGGED — WAITING", AMBER)
            elif self.engine.muted:
                self._set_status_badge("MUTED", AMBER)
            elif self.engine.is_livekit_connected():
                elapsed = int(time.monotonic() - (self.broadcast_started_ts or time.monotonic()))
                h, rem = divmod(elapsed, 3600)
                m, s = divmod(rem, 60)
                self._set_status_badge(f"LIVE {h:02d}:{m:02d}:{s:02d}", EMERALD)
            else:
                self._set_status_badge(self._status_text.upper(), AMBER)
        else:
            if self._status_text == "Idle":
                self._set_status_badge("IDLE", BORDER)

        # Draw VU meters
        c = self.meter_canvas
        w = max(200, c.winfo_width())
        c.delete("all")
        l_val, r_val, out_val = self._levels
        rows = [
            ("L", l_val, 8, EMERALD),
            ("R", r_val, 26, EMERALD),
            ("OUT", out_val, 44, AMBER if self.engine.gain > 1.05 else "#38bdf8"),
        ]
        bar_x0 = 42
        bar_w = w - bar_x0 - 10
        for label, val, y, color in rows:
            c.create_text(8, y + 6, anchor="w", text=label, fill=MUTED, font=("Menlo", 9, "bold"))
            c.create_rectangle(bar_x0, y, bar_x0 + bar_w, y + 12, fill="#0f172a", outline="")
            fill_w = int(bar_w * max(0.0, min(1.0, val)))
            if fill_w > 0:
                bar_color = RED if val > 0.92 else color
                c.create_rectangle(bar_x0, y, bar_x0 + fill_w, y + 12, fill=bar_color, outline="")

        self.root.after(80, self._ui_tick)

    def _on_close(self) -> None:
        self._save_current_prefs()
        self._stop_all()
        self.engine.stop_monitor()
        self.root.destroy()


def main() -> None:
    if "--check" in sys.argv:
        missing = check_dependencies()
        devices = list_input_devices(refresh=False)
        print(f"missing_deps={missing}")
        print(f"input_devices={[d.label for d in devices]}")
        return

    root = tk.Tk()
    VocNixBoothApp(root)
    root.mainloop()


if __name__ == "__main__":
    main()
