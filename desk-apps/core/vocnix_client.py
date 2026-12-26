"""Minimal VocNix HTTP API client using only Python stdlib (zero extra deps)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import http.cookiejar
import json
import re
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse

UUID_SUFFIX_RE = re.compile(
    r"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$",
    re.IGNORECASE,
)


@dataclass
class TranslatorChannel:
    id: str
    language_name: str
    language_code: str
    room_status: str
    secure_room_token: str

    @property
    def display_label(self) -> str:
        status_tag = "LIVE" if self.room_status == "live" else "Ready"
        return f"{self.language_name} ({self.language_code.upper()}) — {status_tag}"


@dataclass
class TranslatorSessionInfo:
    token: str
    ws_url: str
    session_id: str
    room_id: str
    livekit_room_name: str
    language_name: str
    language_code: str
    event_title: str
    use_mono: bool


class VocNixApiError(Exception):
    def __init__(self, message: str, status: int = 0):
        super().__init__(message)
        self.status = status


def parse_translator_input(raw: str) -> Tuple[str, str, Optional[str]]:
    """
    Parse user input into (kind, value, detected_base_url).
    kind is one of:
      - 'event_portal': value is event UUID from /<slug>-<uuid>/translate
      - 'room_token': value is secure_room_token from /translator/room/<token> or raw token
    """
    text = (raw or "").strip()
    if not text:
        raise VocNixApiError("Please enter a Translator Portal URL, Room URL, or Room Token.")

    detected_base: Optional[str] = None
    path = text

    if text.startswith("http://") or text.startswith("https://"):
        parsed = urlparse(text)
        detected_base = f"{parsed.scheme}://{parsed.netloc}"
        path = parsed.path or ""

    path_clean = path.strip().strip("/")

    # Match /translator/room/<token>
    room_match = re.search(r"translator/room/([^/?#]+)", path_clean, re.IGNORECASE)
    if room_match:
        return ("room_token", room_match.group(1).strip(), detected_base)

    # Match /<slug>-<uuid>/translate or /<slug>-<uuid>/listen (common event link)
    portal_match = re.match(r"^([^/]+)/(?:translate|listen)$", path_clean, re.IGNORECASE)
    if portal_match:
        slug_part = portal_match.group(1)
        uuid_match = UUID_SUFFIX_RE.search(slug_part)
        if uuid_match:
            return ("event_portal", uuid_match.group(1), detected_base)

    if re.match(r"^listen/[^/]+$", path_clean, re.IGNORECASE):
        raise VocNixApiError(
            "That looks like a public Audience link (/listen/...). Please paste the Translator Portal link (/<event>-<id>/translate) or a Translator Room link (/translator/room/...)."
        )

    # If user pasted just the slug-<uuid> or UUID itself
    if detected_base is None and UUID_SUFFIX_RE.fullmatch(path_clean):
        return ("event_portal", path_clean, None)

    # Otherwise treat as raw secure room token
    return ("room_token", text, detected_base)


class VocNixClient:
    def __init__(self, base_url: str = "https://vocnix.site", timeout: float = 15.0):
        self.base_url = (base_url or "https://vocnix.site").strip().rstrip("/")
        self.timeout = timeout
        self._cookies = http.cookiejar.CookieJar()
        self._opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self._cookies)
        )

    def set_base_url(self, base_url: str) -> None:
        cleaned = (base_url or "https://vocnix.site").strip().rstrip("/")
        if cleaned:
            self.base_url = cleaned

    def _request_json(
        self,
        method: str,
        path: str,
        payload: Optional[Dict] = None,
    ) -> Dict:
        url = f"{self.base_url}{path}"
        data = None
        headers = {
            "Accept": "application/json",
            "User-Agent": "VocNix-Booth-Desktop/1.0",
        }
        if payload is not None:
            data = json.dumps(payload).encode("utf-8")
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with self._opener.open(req, timeout=self.timeout) as resp:
                body = resp.read().decode("utf-8", errors="replace")
                return json.loads(body) if body else {}
        except urllib.error.HTTPError as err:
            raw = err.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(raw)
                msg = parsed.get("error") or parsed.get("message") or f"HTTP {err.code}"
            except Exception:
                msg = f"HTTP {err.code}: {raw[:160] or err.reason}"
            raise VocNixApiError(msg, status=err.code) from err
        except urllib.error.URLError as err:
            raise VocNixApiError(f"Network error contacting {self.base_url}: {err.reason}") from err

    def unlock_event_portal(
        self,
        event_id: str,
        password: str,
    ) -> List[TranslatorChannel]:
        if not password or not password.strip():
            raise VocNixApiError("Please enter the event translator password.")

        data = self._request_json(
            "POST",
            f"/api/translator/event/{event_id}/unlock",
            {"password": password.strip()},
        )
        if not data.get("success"):
            raise VocNixApiError(data.get("error") or "Failed to unlock event portal.")

        channels: List[TranslatorChannel] = []
        for item in data.get("channels") or []:
            href = item.get("href") or ""
            m = re.search(r"/translator/room/([^/?#]+)", href)
            if not m:
                continue
            channels.append(
                TranslatorChannel(
                    id=str(item.get("id") or ""),
                    language_name=str(item.get("languageName") or "Language"),
                    language_code=str(item.get("languageCode") or "xx"),
                    room_status=str(item.get("roomStatus") or "idle"),
                    secure_room_token=m.group(1),
                )
            )
        return channels

    def mint_translator_token(
        self,
        secure_room_token: str,
        translator_password: str,
        translator_name: str = "Desktop Line-In Booth",
    ) -> TranslatorSessionInfo:
        payload: Dict[str, str] = {
            "secureRoomToken": secure_room_token.strip(),
            "translatorName": (translator_name or "Desktop Line-In Booth").strip(),
        }
        if translator_password and translator_password.strip():
            payload["translatorPassword"] = translator_password.strip()

        data = self._request_json("POST", "/api/livekit/translator-token", payload)
        if not data.get("success"):
            raise VocNixApiError(data.get("error") or "Failed to authenticate translator room.")

        room = data.get("room") or {}
        return TranslatorSessionInfo(
            token=str(data["token"]),
            ws_url=str(data["wsUrl"]),
            session_id=str(data["sessionId"]),
            room_id=str(room.get("id") or ""),
            livekit_room_name=str(room.get("livekitRoomName") or ""),
            language_name=str(room.get("languageName") or "Translation"),
            language_code=str(room.get("languageCode") or "xx"),
            event_title=str(room.get("eventTitle") or "VocNix Event"),
            use_mono=bool(room.get("useMono", True)),
        )

    def send_heartbeat(self, session_id: str) -> None:
        if not session_id:
            return
        self._request_json("PATCH", f"/api/sessions/{session_id}", {"action": "resume"})

    def stop_session(self, session_id: str) -> None:
        if not session_id:
            return
        self._request_json("PATCH", f"/api/sessions/{session_id}", {"action": "stop"})


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def mint_direct_livekit_jwt(
    api_key: str,
    api_secret: str,
    room_name: str,
    identity: str = "vocnix_linein_booth",
    display_name: str = "Line-In Booth",
    ttl_seconds: int = 4 * 3600,
) -> str:
    """
    Mint a standard LiveKit HS256 publisher JWT using only Python stdlib.
    Works with any self-hosted LiveKit server or LiveKit Cloud project.
    """
    key = (api_key or "").strip()
    secret = (api_secret or "").strip()
    room = (room_name or "").strip()
    if not key or not secret or not room:
        raise VocNixApiError("API Key, API Secret, and Room Name are all required for Direct LiveKit mode.")

    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "iss": key,
        "sub": identity.strip() or "vocnix_linein_booth",
        "name": display_name.strip() or "Line-In Booth",
        "nbf": now - 5,
        "exp": now + max(60, int(ttl_seconds)),
        "video": {
            "room": room,
            "roomJoin": True,
            "canPublish": True,
            "canSubscribe": True,
            "canPublishData": True,
        },
    }
    header_b64 = _b64url(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_b64 = _b64url(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
    sig = hmac.new(secret.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header_b64}.{payload_b64}.{_b64url(sig)}"

