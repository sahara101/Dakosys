#!/usr/bin/env python3
"""Dashboard authentication: local argon2 login and OIDC via Authlib, with server-side sessions."""

import hashlib
import hmac
import json
import logging
import os
import secrets
import threading
import time
from collections import deque
from typing import Any, Deque, Dict, List, Optional
from urllib.parse import urlencode, urlsplit

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from authlib.integrations.starlette_client import OAuth, OAuthError
from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from pydantic import BaseModel, Field
from starlette.middleware.sessions import SessionMiddleware

logger = logging.getLogger("dakosys.web.auth")

DEFAULT_SESSION_MAX_AGE = 7 * 24 * 3600
PUBLIC_API_PREFIX = "/api/auth/"
CSRF_HEADER = "x-dakosys-csrf"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}
LOGIN_MAX_FAILURES = 5
LOGIN_FAILURE_WINDOW = 300
MIN_PASSWORD_LENGTH = 8

_hasher = PasswordHasher()
_verify_slots = threading.BoundedSemaphore(2)
_oauth = OAuth()
_settings: Optional["AuthSettings"] = None
_runtime: Dict[str, Any] = {"data_dir": "", "store": None}
_throttle_ref: Dict[str, "LoginThrottle"] = {}


def _as_map(value: Any) -> dict:
    """Return value if it is a mapping, else an empty dict."""
    return value if isinstance(value, dict) else {}


def _as_list(value: Any) -> List[str]:
    """Normalise a scalar or list config value into a list of strings."""
    if value is None:
        return []
    if isinstance(value, (list, tuple, set)):
        return [str(v) for v in value if v is not None and str(v) != ""]
    return [str(value)] if str(value) != "" else []


def _as_int(value: Any, default: int, key: str) -> int:
    """Parse a positive integer config value, falling back to default."""
    if value in (None, ""):
        return default
    try:
        parsed = int(value)
        if parsed > 0:
            return parsed
    except (TypeError, ValueError):
        pass
    logger.warning("Invalid %s %r; using %s", key, value, default)
    return default


def _clean(value: Any, limit: int = 64) -> str:
    """Render untrusted text safely for a single log line."""
    return repr(str(value)[:limit])


class AuthSettings:
    """Parsed web_ui.auth configuration."""

    def __init__(self, config: Optional[dict]):
        auth = _as_map(_as_map(_as_map(config).get("web_ui")).get("auth"))
        local = _as_map(auth.get("local"))
        oidc = _as_map(auth.get("oidc"))

        self.session_max_age = _as_int(auth.get("session_max_age"), DEFAULT_SESSION_MAX_AGE, "web_ui.auth.session_max_age")
        self.secure_cookie = auth.get("secure_cookie") is True

        self.local_username = str(local.get("username") or "")
        self.local_password_hash = str(local.get("password_hash") or "")
        self.local_enabled = local.get("enabled") is True and bool(self.local_username) and bool(self.local_password_hash)

        self.oidc_name = str(oidc.get("name") or "SSO")
        self.oidc_discovery_url = str(oidc.get("discovery_url") or "")
        self.oidc_client_id = str(oidc.get("client_id") or "")
        self.oidc_client_secret = str(oidc.get("client_secret") or "")
        scopes = str(oidc.get("scopes") or "openid profile email").split()
        if "openid" not in scopes:
            scopes.insert(0, "openid")
        self.oidc_scopes = " ".join(scopes)
        self.oidc_redirect_uri = str(oidc.get("redirect_uri") or "")
        self.oidc_username_claim = str(oidc.get("username_claim") or "preferred_username")
        self.oidc_groups_claim = str(oidc.get("groups_claim") or "groups")
        self.oidc_allowed_users = [u.lower() for u in _as_list(oidc.get("allowed_users"))]
        self.oidc_allowed_groups = _as_list(oidc.get("allowed_groups"))
        self.oidc_enabled = oidc.get("enabled") is True and bool(self.oidc_discovery_url) and bool(self.oidc_client_id)

        if local.get("enabled") is True and not self.local_enabled:
            logger.warning("web_ui.auth.local is enabled but username or password_hash is missing; local login disabled")
        if oidc.get("enabled") is True and not self.oidc_enabled:
            logger.warning("web_ui.auth.oidc is enabled but discovery_url or client_id is missing; OIDC login disabled")
        if self.oidc_enabled and not (self.oidc_allowed_users or self.oidc_allowed_groups):
            logger.warning("web_ui.auth.oidc has no allowed_users or allowed_groups; every OIDC login will be denied")

    @property
    def enabled(self) -> bool:
        """Whether any login method is active."""
        return self.local_enabled or self.oidc_enabled

    def fingerprint(self) -> str:
        """Digest of everything that should invalidate existing sessions when changed."""
        local = [self.local_username, self.local_password_hash] if self.local_enabled else None
        oidc = [
            self.oidc_discovery_url, self.oidc_client_id, self.oidc_username_claim, self.oidc_groups_claim,
            sorted(self.oidc_allowed_users), sorted(self.oidc_allowed_groups),
        ] if self.oidc_enabled else None
        material = json.dumps([local, oidc, self.session_max_age])
        return hashlib.sha256(material.encode()).hexdigest()


def _live(record: Any, now: float) -> bool:
    """Whether a stored session record is well-formed and unexpired."""
    if not isinstance(record, dict) or not isinstance(record.get("user"), dict):
        return False
    exp = record.get("exp")
    return isinstance(exp, (int, float)) and exp > now


class SessionStore:
    """Server-side session table persisted to the data directory."""

    def __init__(self, path: str, fingerprint: str):
        self._path = path
        self._lock = threading.Lock()
        self._sessions: Dict[str, Dict[str, Any]] = {}
        try:
            with open(path, "r") as f:
                data = json.load(f)
            if isinstance(data, dict) and data.get("fingerprint") == fingerprint:
                self._sessions = _as_map(data.get("sessions"))
            elif data:
                logger.info("Auth settings changed; existing dashboard sessions were signed out")
        except FileNotFoundError:
            pass
        except Exception as e:
            logger.warning("Could not read session store %s: %s", path, e)
        self._fingerprint = fingerprint
        with self._lock:
            self._prune()
            self._save()

    def _prune(self) -> None:
        now = time.time()
        self._sessions = {k: v for k, v in self._sessions.items() if _live(v, now)}

    def _save(self) -> None:
        try:
            tmp = self._path + ".tmp"
            fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w") as f:
                json.dump({"fingerprint": self._fingerprint, "sessions": self._sessions}, f)
            os.replace(tmp, self._path)
        except Exception as e:
            logger.warning("Could not persist session store %s: %s", self._path, e)

    def create(self, user: Dict[str, str], max_age: int, id_token: Optional[str] = None) -> str:
        """Create a session and return its id."""
        sid = secrets.token_urlsafe(32)
        with self._lock:
            self._prune()
            self._sessions[sid] = {"user": user, "exp": time.time() + max_age, "id_token": id_token}
            self._save()
        return sid

    def get(self, sid: Any) -> Optional[Dict[str, Any]]:
        """Return a live session record or None."""
        if not isinstance(sid, str):
            return None
        record = self._sessions.get(sid)
        return record if _live(record, time.time()) else None

    def delete(self, sid: Any) -> Optional[Dict[str, Any]]:
        """Remove a session and return its record."""
        if not isinstance(sid, str):
            return None
        with self._lock:
            record = self._sessions.pop(sid, None)
            if record is not None:
                self._save()
        return record


class LoginThrottle:
    """Per-client limit on failed local logins."""

    def __init__(self, max_failures: int, window: int):
        self._max = max_failures
        self._window = window
        self._lock = threading.Lock()
        self._failures: Dict[str, Deque[float]] = {}

    def _recent(self, key: str) -> Deque[float]:
        q = self._failures.get(key) or deque()
        cutoff = time.time() - self._window
        while q and q[0] < cutoff:
            q.popleft()
        if q:
            self._failures[key] = q
        else:
            self._failures.pop(key, None)
        return q

    def blocked(self, key: str) -> bool:
        """Whether the client has used up its failures for the window."""
        with self._lock:
            return len(self._recent(key)) >= self._max

    def fail(self, key: str) -> None:
        """Record a failed attempt."""
        with self._lock:
            q = self._recent(key)
            q.append(time.time())
            self._failures[key] = q

    def reset(self, key: str) -> None:
        """Forget failures after a successful login."""
        with self._lock:
            self._failures.pop(key, None)


class LoginPayload(BaseModel):
    username: str = Field(..., max_length=256)
    password: str = Field(..., max_length=1024)


def hash_password(password: str) -> str:
    """Return an argon2id hash for the given password."""
    return _hasher.hash(password)


def local_login_block(username: str, password: str) -> Dict[str, Any]:
    """Build a web_ui.auth.local config block, validating the credentials."""
    username = username.strip()
    if not username or len(username) > 256:
        raise ValueError("Username must be 1 to 256 characters")
    if len(password) < MIN_PASSWORD_LENGTH or len(password) > 1024:
        raise ValueError(f"Password must be {MIN_PASSWORD_LENGTH} to 1024 characters")
    return {"enabled": True, "username": username, "password_hash": hash_password(password)}


def apply_config(config: Optional[dict]) -> "AuthSettings":
    """Load auth settings from config into the running app."""
    global _settings, _oauth
    fresh = AuthSettings(config)
    if _settings is None:
        _settings = fresh
    else:
        _settings.__dict__.update(fresh.__dict__)
    _runtime["store"] = (
        SessionStore(os.path.join(_runtime["data_dir"], ".sessions.json"), fresh.fingerprint())
        if fresh.enabled else None
    )
    _oauth = OAuth()
    if fresh.oidc_enabled:
        _oauth.register(
            name="oidc",
            server_metadata_url=fresh.oidc_discovery_url,
            client_id=fresh.oidc_client_id,
            client_secret=fresh.oidc_client_secret or None,
            client_kwargs={"scope": fresh.oidc_scopes, "code_challenge_method": "S256"},
        )
    if fresh.enabled:
        methods = [m for m, on in (("local", fresh.local_enabled), ("oidc", fresh.oidc_enabled)) if on]
        logger.warning("Dashboard authentication enabled: %s", ", ".join(methods))
    else:
        logger.warning("Dashboard authentication is disabled; anyone who can reach the web UI has full access")
    return _settings


def current_settings() -> "AuthSettings":
    """Return the live auth settings."""
    return _settings


def session_record(request: Request) -> Optional[Dict[str, Any]]:
    """Return the caller's live session record, if any."""
    store = _runtime["store"]
    return store.get(request.session.get("sid")) if store else None


def start_session(request: Request, name: str, method: str, id_token: Optional[str] = None) -> None:
    """Replace the caller's session with a fresh one for the given user."""
    store = _runtime["store"]
    store.delete(request.session.get("sid"))
    request.session.clear()
    request.session["sid"] = store.create({"name": name, "method": method}, _settings.session_max_age, id_token)


def check_password(password: str, throttle_key: str) -> bool:
    """Verify a password against the local hash, throttled and bounded like login."""
    throttle = _throttle_ref["login"]
    if throttle.blocked(throttle_key):
        raise HTTPException(status_code=429, detail="Too many failed attempts, try again in a few minutes")
    if not _verify_slots.acquire(timeout=2):
        raise HTTPException(status_code=429, detail="Too many login attempts in progress, try again shortly")
    try:
        ok = _hasher.verify(_settings.local_password_hash, password)
    except (VerificationError, InvalidHashError):
        ok = False
    finally:
        _verify_slots.release()
    if ok:
        throttle.reset(throttle_key)
    else:
        throttle.fail(throttle_key)
    return ok


def _load_session_secret(data_dir: str) -> str:
    """Read the persisted cookie signing key, creating it on first use."""
    path = os.path.join(data_dir, ".session_secret")
    try:
        if os.path.exists(path):
            with open(path, "r") as f:
                value = f.read().strip()
            if value:
                return value
        os.makedirs(data_dir, exist_ok=True)
        value = secrets.token_urlsafe(64)
        fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w") as f:
            f.write(value)
        return value
    except OSError as e:
        logger.warning("Could not persist session key at %s (%s); sessions will not survive a restart", path, e)
        return secrets.token_urlsafe(64)


def _safe_next(value: Optional[str]) -> str:
    """Allow only same-origin relative redirect targets."""
    if not value or not value.startswith("/") or value.startswith("//") or value.startswith("/\\"):
        return "/"
    return value


def _client_ip(request: Request) -> str:
    """Client address as seen by uvicorn, after any trusted proxy headers."""
    return request.client.host if request.client else "unknown"


def _oidc_authorized(settings: AuthSettings, claims: Dict[str, Any]) -> Optional[str]:
    """Return the username if claims satisfy the allow lists, else None."""
    username = str(claims.get(settings.oidc_username_claim) or claims.get("sub") or "")
    email_verified = claims.get("email_verified") is True
    identities = set()
    if email_verified or "email" not in settings.oidc_username_claim.lower():
        identities.add(username.lower())
    if email_verified and claims.get("email"):
        identities.add(str(claims["email"]).lower())
    identities.discard("")
    if any(u in identities for u in settings.oidc_allowed_users):
        return username
    groups = _as_list(claims.get(settings.oidc_groups_claim))
    if any(g in settings.oidc_allowed_groups for g in groups):
        return username
    return None


def install(app: FastAPI, config: Optional[dict], data_dir: str) -> AuthSettings:
    """Attach auth routes and middleware to the app according to config."""
    _runtime["data_dir"] = data_dir
    settings = apply_config(config)
    throttle = _throttle_ref.setdefault("login", LoginThrottle(LOGIN_MAX_FAILURES, LOGIN_FAILURE_WINDOW))
    router = APIRouter(prefix="/api/auth")
    current_session = session_record

    def public_origin(request: Request) -> str:
        if settings.oidc_redirect_uri:
            parts = urlsplit(settings.oidc_redirect_uri)
            return f"{parts.scheme}://{parts.netloc}"
        return str(request.base_url).rstrip("/")

    @router.get("/me")
    def auth_me(request: Request):
        """Report auth state and available login methods."""
        record = current_session(request)
        return {
            "auth_enabled": settings.enabled,
            "authenticated": (not settings.enabled) or bool(record),
            "user": record["user"] if record else None,
            "methods": {
                "local": settings.local_enabled,
                "oidc": {"name": settings.oidc_name} if settings.oidc_enabled else None,
            },
        }

    @router.post("/login")
    def auth_login(payload: LoginPayload, request: Request):
        """Authenticate with the local username and password."""
        if not settings.local_enabled:
            raise HTTPException(status_code=400, detail="Local login is disabled")
        ip = _client_ip(request)
        throttle_key = f"{ip}|{payload.username.lower()}"
        if throttle.blocked(throttle_key):
            logger.warning("Dashboard login throttled for user %s from %s", _clean(payload.username), ip)
            raise HTTPException(status_code=429, detail="Too many failed attempts, try again in a few minutes")
        if not _verify_slots.acquire(timeout=2):
            raise HTTPException(status_code=429, detail="Too many login attempts in progress, try again shortly")
        try:
            password_ok = _hasher.verify(settings.local_password_hash, payload.password)
        except (VerificationError, InvalidHashError):
            password_ok = False
        finally:
            _verify_slots.release()
        user_ok = hmac.compare_digest(payload.username.encode(), settings.local_username.encode())
        if not (password_ok and user_ok):
            throttle.fail(throttle_key)
            logger.warning("Dashboard login failed for user %s from %s", _clean(payload.username), ip)
            raise HTTPException(status_code=401, detail="Invalid username or password")
        throttle.reset(throttle_key)
        start_session(request, settings.local_username, "local")
        logger.info("Dashboard login for user %s from %s", _clean(settings.local_username), ip)
        return {"success": True}

    @router.get("/oidc/login")
    async def oidc_login(request: Request, next: Optional[str] = None):
        """Redirect to the identity provider."""
        if not settings.oidc_enabled:
            raise HTTPException(status_code=400, detail="OIDC login is disabled")
        request.session["oidc_next"] = _safe_next(next)
        redirect_uri = settings.oidc_redirect_uri or str(request.url_for("oidc_callback"))
        try:
            return await _oauth.oidc.authorize_redirect(request, redirect_uri)
        except Exception as e:
            logger.error("OIDC provider unavailable: %s", e)
            return RedirectResponse("/login?error=Identity+provider+unavailable", status_code=303)

    @router.get("/oidc/callback", name="oidc_callback")
    async def oidc_callback(request: Request):
        """Complete the OIDC authorization code flow."""
        if not settings.oidc_enabled:
            raise HTTPException(status_code=400, detail="OIDC login is disabled")
        next_url = _safe_next(request.session.pop("oidc_next", None))
        try:
            token = await _oauth.oidc.authorize_access_token(request)
            claims: Dict[str, Any] = dict(token.get("userinfo") or {})
            if settings.oidc_groups_claim not in claims or settings.oidc_username_claim not in claims:
                try:
                    claims = {**dict(await _oauth.oidc.userinfo(token=token)), **claims}
                except Exception as e:
                    logger.debug("OIDC userinfo lookup failed: %s", e)
        except OAuthError as e:
            logger.warning("OIDC login failed from %s: %s", _client_ip(request), _clean(e.error))
            return RedirectResponse("/login?error=Sign-in+failed", status_code=303)
        except Exception as e:
            logger.error("OIDC callback error: %s", e)
            return RedirectResponse("/login?error=Sign-in+failed", status_code=303)

        username = _oidc_authorized(settings, claims)
        if not username:
            logger.warning("OIDC user %s from %s is not in allowed_users or allowed_groups",
                           _clean(claims.get(settings.oidc_username_claim) or claims.get("sub")), _client_ip(request))
            return RedirectResponse("/login?error=Your+account+is+not+allowed+to+access+DAKOSYS", status_code=303)

        start_session(request, username, "oidc", token.get("id_token"))
        logger.info("Dashboard OIDC login for user %s from %s", _clean(username), _client_ip(request))
        return RedirectResponse(next_url, status_code=303)

    @router.post("/logout")
    async def auth_logout(request: Request):
        """End the session and return where the browser should go next."""
        store = _runtime["store"]
        record = store.delete(request.session.get("sid")) if store else None
        request.session.clear()
        redirect = "/login"
        if record and settings.oidc_enabled and record["user"].get("method") == "oidc":
            try:
                metadata = await _oauth.oidc.load_server_metadata()
                end_session = metadata.get("end_session_endpoint")
                if end_session:
                    params = {"client_id": settings.oidc_client_id,
                              "post_logout_redirect_uri": public_origin(request) + "/login"}
                    if record.get("id_token"):
                        params["id_token_hint"] = record["id_token"]
                    redirect = f"{end_session}{'&' if '?' in end_session else '?'}{urlencode(params)}"
            except Exception as e:
                logger.debug("OIDC end_session lookup failed: %s", e)
        return {"redirect": redirect}

    app.include_router(router)

    @app.middleware("http")
    async def guard_api(request: Request, call_next):
        """Require the CSRF header on API writes and a live session when auth is enabled."""
        path = request.url.path
        if path.startswith("/api/"):
            if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != "1":
                return JSONResponse({"detail": "Missing X-DAKOSYS-CSRF header"}, status_code=403)
            if settings.enabled and not path.startswith(PUBLIC_API_PREFIX) and not current_session(request):
                return JSONResponse({"detail": "Not authenticated"}, status_code=401)
        return await call_next(request)

    app.add_middleware(
        SessionMiddleware,
        secret_key=_load_session_secret(data_dir),
        session_cookie="dakosys_session",
        max_age=settings.session_max_age,
        same_site="lax",
        https_only=settings.secure_cookie,
    )

    return settings
