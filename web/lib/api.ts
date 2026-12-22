// API client — all calls use relative URLs (same origin as FastAPI)
import type {
  StatusResponse,
  TVStatusResponse,
  LibrariesResponse,
  ConfigResponse,
  LogsResponse,
  RunResponse,
  RunStatusResponse,
  ServiceName,
  AnimeScheduleResponse,
  TraktListsResponse,
  PlexShowsResponse,
  AflSearchResponse,
  AflEpisodesResponse,
  AddAnimeResponse,
  MappingErrorsResponse,
  FixMappingResponse,
  TitleMappingsResponse,
  NextAiringResponse,
  TraktAuthStatus,
  TraktDeviceCodeResponse,
  TraktDevicePollResponse,
  SetupResponse,
  PlexLibrariesSetupResponse,
  TraktTestResult,
  IgnoredMappingsResponse,
  AuthMeResponse,
  LoginResponse,
  LogoutResponse,
  SettingsResponse,
  ScheduleConfig,
  ScheduleUpdateResponse,
  TestResult,
  PlexTestResult,
  CredentialsUpdateResponse,
} from "@/types/api";

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string | null;

  constructor(status: number, text: string) {
    super(`API error ${status}: ${text}`);
    this.name = "ApiError";
    this.status = status;
    this.detail = parseDetail(text);
  }
}

function parseDetail(text: string): string | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && "detail" in parsed) {
      const { detail } = parsed as { detail: unknown };
      return typeof detail === "string" ? detail : null;
    }
  } catch {
    return null;
  }
  return null;
}

export function safeNextPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return null;
  }
  return value;
}

export function isLoginPath(path: string): boolean {
  return /^\/login(?:[/?#]|$)/.test(path);
}

export function loginPath(next?: string | null): string {
  const target = safeNextPath(next);
  return target && !isLoginPath(target) ? `/login?next=${encodeURIComponent(target)}` : "/login";
}

export function currentPath(): string {
  return window.location.pathname + window.location.search;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("X-DAKOSYS-CSRF", "1");
  const res = await fetch(path, { ...init, headers });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    if (
      res.status === 401 &&
      !path.startsWith("/api/auth/") &&
      typeof window !== "undefined" &&
      !isLoginPath(window.location.pathname)
    ) {
      window.location.href = loginPath(currentPath());
    }
    throw new ApiError(res.status, text);
  }
  return res.json() as Promise<T>;
}

function jsonBody(method: string, body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

export const api = {
  getAuthMe: () => apiFetch<AuthMeResponse>("/api/auth/me", { cache: "no-store" }),

  login: (username: string, password: string) =>
    apiFetch<LoginResponse>("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    }),

  logout: () => apiFetch<LogoutResponse>("/api/auth/logout", { method: "POST" }),

  oidcLoginUrl: (next?: string | null) => {
    const target = safeNextPath(next);
    return target ? `/api/auth/oidc/login?next=${encodeURIComponent(target)}` : "/api/auth/oidc/login";
  },

  getStatus: () => apiFetch<StatusResponse>("/api/status"),

  getTVStatus: () => apiFetch<TVStatusResponse>("/api/tv-status"),

  getNextAiring: () => apiFetch<NextAiringResponse>("/api/tv-status/next-airing"),

  getLibraries: () => apiFetch<LibrariesResponse>("/api/libraries"),

  getConfig: () => apiFetch<ConfigResponse>("/api/config"),

  updateConfig: (config: string) =>
    apiFetch<{ success: boolean }>("/api/config", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ config }),
    }),

  getLogs: (service: ServiceName | "main", lines = 200) =>
    apiFetch<LogsResponse>(`/api/logs/${service}?lines=${lines}`),

  triggerRun: (service: ServiceName) =>
    apiFetch<RunResponse>(`/api/run/${service}`, { method: "POST" }),

  getRunStatus: (service: ServiceName) =>
    apiFetch<RunStatusResponse>(`/api/run/${service}/status`),

  setServiceEnabled: (service: ServiceName, enabled: boolean) =>
    apiFetch<{ success: boolean; service: string; enabled: boolean }>(
      `/api/services/${service}`,
      { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) },
    ),

  getSettings: () => apiFetch<SettingsResponse>("/api/settings", { cache: "no-store" }),

  updateSchedule: (service: ServiceName, schedule: ScheduleConfig) =>
    apiFetch<ScheduleUpdateResponse>(`/api/settings/schedules/${service}`, jsonBody("PUT", schedule)),

  updateNotifications: (enabled: boolean, webhookUrl?: string) =>
    apiFetch<{ success: boolean }>("/api/settings/notifications", jsonBody("PUT", { enabled, webhook_url: webhookUrl })),

  testNotifications: (webhookUrl?: string) =>
    apiFetch<TestResult>("/api/settings/notifications/test", jsonBody("POST", { webhook_url: webhookUrl })),

  testPlex: (url: string, token?: string) =>
    apiFetch<PlexTestResult>("/api/settings/plex/test", jsonBody("POST", { url, token })),

  updatePlex: (url: string, token?: string) =>
    apiFetch<{ success: boolean }>("/api/settings/plex", jsonBody("PUT", { url, token })),

  updateCredentials: (currentPassword: string, username: string, newPassword: string) =>
    apiFetch<CredentialsUpdateResponse>(
      "/api/settings/password",
      jsonBody("PUT", { current_password: currentPassword, username, new_password: newPassword }),
    ),

  getAnimeSchedule: () => apiFetch<AnimeScheduleResponse>("/api/anime-schedule"),

  getTraktAuthStatus: () => apiFetch<TraktAuthStatus>("/api/trakt/status"),

  updateTraktCredentials: (clientId: string, clientSecret: string, username: string) =>
    apiFetch<{ success: boolean }>("/api/trakt/credentials", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, username }),
    }),

  testTraktConnection: () => apiFetch<TraktTestResult>("/api/trakt/test"),

  getTraktLists: () => apiFetch<TraktListsResponse>("/api/trakt/lists"),

  deleteTraktList: (listId: number) =>
    apiFetch<{ success: boolean }>(`/api/trakt/lists/${listId}`, { method: "DELETE" }),

  syncTraktCollections: () =>
    apiFetch<{ started: boolean; message?: string }>("/api/trakt/sync", { method: "POST" }),

  getSyncStatus: () => apiFetch<{ running: boolean }>("/api/trakt/sync/status"),

  getPlexShows: () => apiFetch<PlexShowsResponse>("/api/plex/shows"),

  triggerAnimeRun: (aflName: string) =>
    apiFetch<{ started: boolean; message?: string }>(
      `/api/run/anime/${encodeURIComponent(aflName)}`,
      { method: "POST" },
    ),

  getAnimeRunStatus: (aflName: string) =>
    apiFetch<{ afl_name: string; running: boolean }>(
      `/api/run/anime/${encodeURIComponent(aflName)}/status`,
    ),

  searchAfl: (q: string) =>
    apiFetch<AflSearchResponse>(`/api/afl/search?q=${encodeURIComponent(q)}`),

  getAflEpisodes: (aflName: string) =>
    apiFetch<AflEpisodesResponse>(`/api/afl/episodes/${encodeURIComponent(aflName)}`),

  addAnime: (aflName: string, plexName: string, addToSchedule: boolean) =>
    apiFetch<AddAnimeResponse>("/api/anime/add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ afl_name: aflName, plex_name: plexName, add_to_schedule: addToSchedule }),
    }),

  removeFromSchedule: (aflName: string) =>
    apiFetch<{ success: boolean; afl_name: string }>(
      `/api/anime/schedule/${encodeURIComponent(aflName)}`,
      { method: "DELETE" },
    ),

  getMappingErrors: () => apiFetch<MappingErrorsResponse>("/api/mappings/errors"),

  fixMappings: (animeName: string, episodeType: string, mappings: Record<string, string>) =>
    apiFetch<FixMappingResponse>("/api/mappings/fix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ anime_name: animeName, episode_type: episodeType, mappings }),
    }),

  getTitleMappings: () => apiFetch<TitleMappingsResponse>("/api/mappings/title"),

  updateTitleMapping: (animeName: string, plexTitle: string, traktTitle: string) =>
    apiFetch<FixMappingResponse>("/api/mappings/fix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ anime_name: animeName, episode_type: "", mappings: { [plexTitle]: traktTitle } }),
    }),

  deleteTitleMapping: (animeName: string, plexTitle: string) =>
    apiFetch<{ success: boolean }>("/api/mappings/title", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ anime_name: animeName, plex_title: plexTitle }),
    }),

  getIgnoredMappings: () => apiFetch<IgnoredMappingsResponse>("/api/mappings/ignored"),

  ignoreMappingError: (animeName: string, episodeType: string) =>
    apiFetch<{ success: boolean }>("/api/mappings/ignore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ anime_name: animeName, episode_type: episodeType }),
    }),

  unignoreMappingError: (animeName: string, episodeType: string) =>
    apiFetch<{ success: boolean }>("/api/mappings/ignore", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ anime_name: animeName, episode_type: episodeType }),
    }),

  getPlexLibrariesForSetup: (url: string, token: string) =>
    apiFetch<PlexLibrariesSetupResponse>("/api/setup/plex/libraries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, token }),
    }),

  getTraktDeviceCode: (clientId: string) =>
    apiFetch<TraktDeviceCodeResponse>("/api/setup/trakt/device-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: clientId }),
    }),

  pollTraktDeviceToken: (deviceCode: string, clientId: string, clientSecret: string) =>
    apiFetch<TraktDevicePollResponse>("/api/setup/trakt/device-poll", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_code: deviceCode, client_id: clientId, client_secret: clientSecret }),
    }),

  runSetup: (payload: object) =>
    apiFetch<SetupResponse>("/api/setup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),
};
