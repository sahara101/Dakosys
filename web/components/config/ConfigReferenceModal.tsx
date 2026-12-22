"use client";

import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalBody,
  Accordion,
  AccordionItem,
  Chip,
} from "@nextui-org/react";

interface Field {
  key: string;
  type: string;
  default?: string;
  description: string;
}

interface Section {
  title: string;
  yamlPath?: string;
  description?: string;
  fields: Field[];
}

const SECTIONS: Section[] = [
  {
    title: "General",
    description: "Top-level settings.",
    fields: [
      { key: "timezone", type: "string", default: "UTC", description: 'Timezone for scheduling. E.g. "Europe/Paris", "America/New_York".' },
      { key: "date_format", type: "DD/MM | MM/DD", default: "DD/MM", description: "Order of day and month in displayed dates." },
      { key: "tmdb_api_key", type: "string", description: "TMDB API key. Required by metadata_provider tmdb and tvdb, and by the Next Airing poster view. Under tvdb it supplies show status \u2014 including CANCELLED, which TheTVDB does not distinguish from ended \u2014 while TheTVDB supplies the air times." },
      { key: "tvdb_api_key", type: "string", description: "Your own TheTVDB v4 project API key. Optional — when set, DAKOSYS calls TheTVDB directly instead of going through the DAKOSYS proxy. The TheTVDB dashboard may show a working key as INACTIVE, so DAKOSYS verifies it at startup rather than trusting the badge." },
    ],
  },
  {
    title: "Plex",
    yamlPath: "plex:",
    fields: [
      { key: "url", type: "string", default: "http://localhost:32400", description: "URL of your Plex Media Server." },
      { key: "token", type: "string", description: "Plex authentication token (X-Plex-Token)." },
      { key: "libraries.anime", type: "list[string]", description: "Anime library names. Used by Anime Episode Type (episode matching), TV Status Tracker (status overlays), and Size Overlay." },
      { key: "libraries.tv", type: "list[string]", description: "TV show library names. Used by TV Status Tracker and Size Overlay." },
      { key: "libraries.movie", type: "list[string]", description: "Movie library names. Used by Size Overlay." },
    ],
  },
  {
    title: "Trakt",
    yamlPath: "trakt:",
    fields: [
      { key: "client_id", type: "string", description: "Trakt API application client ID." },
      { key: "client_secret", type: "string", description: "Trakt API application client secret." },
      { key: "username", type: "string", description: "Your Trakt username." },
      { key: "redirect_uri", type: "string", default: "urn:ietf:wg:oauth:2.0:oob", description: "OAuth redirect URI. Use the default unless you have a custom app." },
      { key: "access_token", type: "string", description: "OAuth access token — set automatically after authentication." },
      { key: "refresh_token", type: "string", description: "OAuth refresh token — set automatically after authentication." },
    ],
  },
  {
    title: "Lists",
    yamlPath: "lists:",
    fields: [
      { key: "default_privacy", type: "private | public", default: "private", description: "Default visibility for newly created Trakt lists." },
    ],
  },
  {
    title: "Kometa Config",
    yamlPath: "kometa_config:",
    fields: [
      { key: "yaml_output_dir", type: "string", default: "/kometa/config/overlays", description: "Directory where DAKOSYS writes Kometa overlay YAML files." },
      { key: "collections_dir", type: "string", default: "/kometa/config/collections", description: "Directory where DAKOSYS writes Kometa collections YAML files." },
      { key: "font_directory", type: "string", default: "config/fonts", description: "Path to the fonts directory used in overlays." },
      { key: "asset_directory", type: "string", default: "config/assets", description: "Path to the assets directory used in overlays." },
    ],
  },
  {
    title: "Scheduler",
    yamlPath: "scheduler:",
    description: "Configure when each service runs. Each service key (anime_episode_type, tv_status_tracker, size_overlay) accepts the same schedule fields.",
    fields: [
      { key: "type", type: "daily | hourly | weekly | monthly | cron | run", description: "Schedule type. \"run\" means run once at startup only." },
      { key: "times", type: "list[HH:MM]", default: '["03:00"]', description: "Used with type: daily. One or more times to run each day." },
      { key: "minute", type: "integer", default: "0", description: "Used with type: hourly. Which minute of the hour to run." },
      { key: "days", type: "list[string]", default: '["monday"]', description: 'Used with type: weekly. Day names e.g. ["monday", "friday"].' },
      { key: "time", type: "HH:MM", default: "03:00", description: "Used with type: weekly and monthly. Time of day to run." },
      { key: "dates", type: "list[integer]", default: "[1]", description: "Used with type: monthly. Day numbers of the month e.g. [1, 15]." },
      { key: "expression", type: "cron string", default: "0 3 * * *", description: 'Used with type: cron. Standard 5-part cron expression e.g. "0 3 * * *".' },
      { key: "scheduled_anime", type: "list[string]", description: "AFL slugs of anime to auto-update on each Anime Episode Type run." },
    ],
  },
  {
    title: "Service — Anime Episode Type",
    yamlPath: "services:\n  anime_episode_type:",
    description: "Manages Trakt lists of anime episodes categorised by type (filler, manga canon, anime canon, mixed). Requires Trakt VIP.",
    fields: [
      { key: "enabled", type: "boolean", default: "false", description: "Enable or disable this service." },
      { key: "libraries", type: "list[string]", description: "Plex library names this service operates on." },
      { key: "overlay.horizontal_align", type: "left | center | right", default: "center", description: "Horizontal anchor of the overlay banner." },
      { key: "overlay.horizontal_offset", type: "integer", default: "0", description: "Pixel offset from the horizontal anchor." },
      { key: "overlay.vertical_align", type: "top | center | bottom", default: "top", description: "Vertical anchor of the overlay banner." },
      { key: "overlay.vertical_offset", type: "integer", default: "0", description: "Pixel offset from the vertical anchor." },
      { key: "overlay.font_size", type: "integer", default: "75", description: "Font size in pixels." },
      { key: "overlay.back_width", type: "integer", default: "1920", description: "Banner background width in pixels." },
      { key: "overlay.back_height", type: "integer", default: "125", description: "Banner background height in pixels." },
      { key: "overlay.back_color", type: "hex color", default: "#262626", description: "Banner background color." },
    ],
  },
  {
    title: "Service — TV Status Tracker",
    yamlPath: "services:\n  tv_status_tracker:",
    description: "Creates Kometa overlays showing a show's airing status (AIRING, ENDED, RETURNING, etc.) and upcoming air dates.",
    fields: [
      { key: "enabled", type: "boolean", default: "false", description: "Enable or disable this service." },
      { key: "libraries", type: "list[string]", description: "Plex library names this service operates on." },
      { key: "colors.AIRING", type: "hex color", default: "#006580", description: "Overlay background color for currently airing shows." },
      { key: "colors.ENDED", type: "hex color", default: "#000000", description: "Overlay background color for ended shows." },
      { key: "colors.CANCELLED", type: "hex color", default: "#FF0000", description: "Overlay background color for cancelled shows." },
      { key: "colors.RETURNING", type: "hex color", default: "#008000", description: "Overlay background color for returning shows." },
      { key: "colors.SEASON_FINALE", type: "hex color", default: "#9932CC", description: "Overlay background color for season finales." },
      { key: "colors.MID_SEASON_FINALE", type: "hex color", default: "#FFA500", description: "Overlay background color for mid-season finales." },
      { key: "colors.FINAL_EPISODE", type: "hex color", default: "#8B0000", description: "Overlay background color for the final episode." },
      { key: "colors.SEASON_PREMIERE", type: "hex color", default: "#228B22", description: "Overlay background color for season premieres." },
      { key: "labels.ended", type: "string", default: "E N D E D", description: "Display text for ended shows. Overrides the English default." },
      { key: "labels.cancelled", type: "string", default: "C A N C E L L E D", description: "Display text for cancelled shows." },
      { key: "labels.returning", type: "string", default: "R E T U R N I N G", description: "Display text for returning shows." },
      { key: "labels.airing", type: "string", default: "AIRING", description: "Display text for airing shows. Air date is appended automatically." },
      { key: "labels.season_finale", type: "string", default: "SEASON FINALE", description: "Display text for season finales. Air date is appended." },
      { key: "labels.mid_season_finale", type: "string", default: "MID SEASON FINALE", description: "Display text for mid-season finales. Air date is appended." },
      { key: "labels.final_episode", type: "string", default: "FINAL EPISODE", description: "Display text for final episodes. Air date is appended." },
      { key: "labels.season_premiere", type: "string", default: "SEASON PREMIERE", description: "Display text for season premieres. Air date is appended." },
      { key: "overlay.overlay_style", type: "background_color | colored_text", default: "background_color", description: "background_color draws the status text on a solid colored bar. colored_text draws the status text in the status color with a transparent background, meant to sit on the gradient enabled by apply_gradient_background. Any other value falls back to background_color with a warning." },
      { key: "overlay.apply_gradient_background", type: "boolean", default: "false", description: "Apply a gradient image behind the status text." },
      { key: "overlay.gradient_name", type: "string", default: "gradient_top.png", description: "Gradient image filename (must exist in asset_directory)." },
      { key: "overlay.font_name", type: "string", default: "Juventus-Fans-Bold.ttf", description: "Font filename (must exist in font_directory)." },
      { key: "overlay.font_path", type: "string", description: "Full path to the font written into the Kometa overlay YAML. Takes precedence over overlay.font_name, which is otherwise joined onto kometa_config.font_directory." },
      { key: "font_path", type: "string", default: "/app/fonts/Juventus-Fans-Bold.ttf", description: "Font DAKOSYS loads locally to measure text width when sizing overlays. Separate from overlay.font_path, which is what Kometa renders with. Falls back to a bundled font, then to DejaVuSans, if the path does not exist." },
      { key: "overlay.font_size", type: "integer", default: "70", description: "Font size in pixels." },
      { key: "overlay.color", type: "hex color", default: "#FFFFFF", description: "Text color." },
      { key: "overlay.back_width", type: "integer", default: "1000", description: "Banner background width in pixels." },
      { key: "overlay.back_height", type: "integer", default: "90", description: "Banner background height in pixels." },
      { key: "overlay.horizontal_align", type: "left | center | right", default: "center", description: "Horizontal anchor." },
      { key: "overlay.horizontal_offset", type: "integer", default: "0", description: "Pixel offset from horizontal anchor." },
      { key: "overlay.vertical_align", type: "top | center | bottom", default: "top", description: "Vertical anchor." },
      { key: "overlay.vertical_offset", type: "integer", default: "0", description: "Pixel offset from vertical anchor." },
      { key: "next_airing.provider", type: "trakt | text_file", default: "text_file", description: "Source for the Next Airing Kometa collection. \"trakt\" syncs a Trakt list; \"text_file\" writes a local ordered ID file and requires Kometa 2.3.1 or newer (which needs Python 3.10+)." },
      { key: "next_airing.text_file_path", type: "string", default: "<collections_dir>/next-airing.txt", description: "Where DAKOSYS writes the ordered ID file. Only used when next_airing.provider is text_file." },
      { key: "next_airing.kometa_text_file_path", type: "string", default: "config/<collections dir>/next-airing.txt", description: "Path written into the collection YAML for Kometa to read. Override if Kometa sees the directory at a different path than DAKOSYS does." },
      { key: "next_airing.kometa_poster_path", type: "string", default: "config/assets/Next Airing/poster.jpg", description: "Poster path written into the collection YAML as file_poster. Override if Kometa sees the directory at a different path than DAKOSYS does." },
      { key: "metadata_provider", type: "trakt | tmdb | tvdb", default: "tvdb when tmdb_api_key is set, else trakt", description: "Source for show status and next-episode data. \"tvdb\" is recommended and is what setup.py configures for new installs: it needs tmdb_api_key, works without tvdb_api_key by using the DAKOSYS proxy, derives exact per-timezone air times from TheTVDB, and restores the FINAL_EPISODE status. \"tmdb\" needs only tmdb_api_key but has no air time of its own. Either, combined with next_airing.provider: text_file, removes the Trakt requirement entirely. When set to trakt and Trakt denies access (401/403/420/426), the run falls back to TMDB automatically if tmdb_api_key is set." },
      { key: "use_tvmaze", type: "boolean", default: "true", description: "Look up real UTC air times from TVmaze so dates convert correctly per timezone, since TMDB alone provides only a calendar date. Under metadata_provider: tvdb this is a fallback, used only for shows TheTVDB has no air time for; TheTVDB always takes precedence. A show neither source covers keeps its bare TMDB date and is never timezone-converted." },
    ],
  },
  {
    title: "Service — Size Overlay",
    yamlPath: "services:\n  size_overlay:",
    description: "Creates Kometa overlays showing file sizes and episode counts for movies and TV shows.",
    fields: [
      { key: "enabled", type: "boolean", default: "false", description: "Enable or disable this service." },
      { key: "movie_libraries", type: "list[string]", description: "Plex movie library names." },
      { key: "tv_libraries", type: "list[string]", description: "Plex TV show library names." },
      { key: "anime_libraries", type: "list[string]", description: "Plex anime library names." },
      { key: "movie_overlay.font_path", type: "string", description: "Relative path to font file for movie overlays." },
      { key: "movie_overlay.font_size", type: "integer", default: "63", description: "Font size for movie overlays." },
      { key: "movie_overlay.font_color", type: "hex color", default: "#FFFFFF", description: "Text color for movie overlays." },
      { key: "movie_overlay.back_color", type: "hex color", default: "#000000", description: "Background color for movie overlays." },
      { key: "movie_overlay.back_width", type: "integer", default: "1920", description: "Banner width for movie overlays." },
      { key: "movie_overlay.back_height", type: "integer", default: "125", description: "Banner height for movie overlays." },
      { key: "movie_overlay.horizontal_align", type: "left | center | right", default: "center", description: "Horizontal anchor for movie overlay." },
      { key: "movie_overlay.horizontal_offset", type: "integer", default: "0", description: "Pixel offset from horizontal anchor." },
      { key: "movie_overlay.vertical_align", type: "top | center | bottom", default: "top", description: "Vertical anchor for movie overlay." },
      { key: "movie_overlay.vertical_offset", type: "integer", default: "0", description: "Pixel offset from vertical anchor." },
      { key: "movie_overlay.apply_gradient_background", type: "boolean", default: "false", description: "Apply a gradient image behind the size text." },
      { key: "movie_overlay.gradient_name", type: "string", default: "gradient_top.png", description: "Gradient image filename." },
      { key: "show_overlay.font_path", type: "string", description: "Relative path to font file for show overlays." },
      { key: "show_overlay.font_size", type: "integer", default: "55", description: "Font size for show overlays." },
      { key: "show_overlay.font_color", type: "hex color", default: "#FFFFFF", description: "Text color for show overlays." },
      { key: "show_overlay.back_color", type: "hex color", default: "#00000099", description: "Background color for show overlays (supports alpha)." },
      { key: "show_overlay.back_width", type: "integer", default: "1920", description: "Banner width for show overlays." },
      { key: "show_overlay.back_height", type: "integer", default: "80", description: "Banner height for show overlays." },
      { key: "show_overlay.horizontal_align", type: "left | center | right", default: "center", description: "Horizontal anchor for show overlay." },
      { key: "show_overlay.horizontal_offset", type: "integer", default: "0", description: "Pixel offset from horizontal anchor." },
      { key: "show_overlay.vertical_align", type: "top | center | bottom", default: "bottom", description: "Vertical anchor for show overlay." },
      { key: "show_overlay.vertical_offset", type: "integer", default: "0", description: "Pixel offset from vertical anchor." },
      { key: "show_overlay.show_episode_count", type: "boolean", default: "false", description: "Append episode count to the size label (e.g. 142 GB · 24 eps)." },
      { key: "show_overlay.apply_gradient_background", type: "boolean", default: "false", description: "Apply a gradient image behind the size text." },
      { key: "show_overlay.gradient_name", type: "string", default: "gradient_bottom.png", description: "Gradient image filename." },
    ],
  },
  {
    title: "Notifications",
    yamlPath: "notifications:",
    description: "Send Discord notifications for errors, updates, and size changes.",
    fields: [
      { key: "enabled", type: "boolean", default: "false", description: "Enable or disable notifications." },
      { key: "discord.webhook_url", type: "string", description: "Discord incoming webhook URL to post notifications to." },
    ],
  },
  {
    title: "Web UI",
    yamlPath: "web_ui:",
    description: "Settings for the built-in web dashboard.",
    fields: [
      { key: "enabled", type: "boolean", default: "true", description: "Set to false to disable the web dashboard entirely." },
      { key: "port", type: "integer", default: "8000", description: "Internal port the web server listens on (map it in docker-compose.yml)." },
    ],
  },
  {
    title: "Web UI Authentication",
    yamlPath: "web_ui.auth:",
    description: "Optional sign-in for the web dashboard using a local account, OIDC single sign-on, or both. If neither local nor oidc is enabled the dashboard stays open to anyone who can reach it. Changes to this block take effect after a container restart.",
    fields: [
      { key: "session_max_age", type: "integer", default: "604800", description: "Session lifetime in seconds before signing in again is required (default 7 days)." },
      { key: "secure_cookie", type: "boolean", default: "false", description: "Mark the session cookie as Secure. Set to true when the dashboard is served over HTTPS; leave false for plain HTTP or the browser will drop the cookie." },
      { key: "local.enabled", type: "boolean", default: "false", description: "Enable username and password sign-in." },
      { key: "local.username", type: "string", default: "admin", description: "Username for the local account." },
      { key: "local.password_hash", type: "string", default: "\"\"", description: "Argon2 hash of the local account password. Generate it with: docker compose run --rm dakosys hash-password" },
      { key: "oidc.enabled", type: "boolean", default: "false", description: "Enable sign-in through an OpenID Connect identity provider." },
      { key: "oidc.name", type: "string", default: "SSO", description: "Label shown on the login button (Sign in with <name>)." },
      { key: "oidc.discovery_url", type: "string", default: "\"\"", description: "Provider discovery document, e.g. https://idp.example.com/.well-known/openid-configuration" },
      { key: "oidc.client_id", type: "string", default: "\"\"", description: "OIDC client ID registered with the identity provider." },
      { key: "oidc.client_secret", type: "string", default: "\"\"", description: "OIDC client secret registered with the identity provider." },
      { key: "oidc.scopes", type: "string", default: "openid profile email", description: "Space-separated scopes requested during sign-in." },
      { key: "oidc.redirect_uri", type: "string", default: "<origin>/api/auth/oidc/callback", description: "Optional callback URL registered with the identity provider. Set it when the dashboard sits behind a reverse proxy that changes the public origin." },
      { key: "oidc.username_claim", type: "string", default: "preferred_username", description: "ID token claim used as the displayed username and matched against allowed_users." },
      { key: "oidc.groups_claim", type: "string", default: "groups", description: "ID token claim holding the user's groups, matched against allowed_groups." },
      { key: "oidc.allowed_users", type: "list", default: "[]", description: "Users allowed to sign in, matched against username_claim or email." },
      { key: "oidc.allowed_groups", type: "list", default: "[]", description: "Groups allowed to sign in. If both allowed_users and allowed_groups are empty, every OIDC sign-in is denied." },
    ],
  },
];

function FieldRow({ field }: { field: Field }) {
  return (
    <div className="py-2 border-b border-zinc-800 last:border-0">
      <div className="flex flex-wrap items-start gap-2 mb-1">
        <code className="text-violet-300 text-xs bg-zinc-900 px-1.5 py-0.5 rounded font-mono">
          {field.key}
        </code>
        <Chip size="sm" variant="flat" className="text-xs h-5 bg-zinc-800 text-zinc-400">
          {field.type}
        </Chip>
        {field.default !== undefined && (
          <Chip size="sm" variant="flat" className="text-xs h-5 bg-zinc-900 text-zinc-500">
            default: {field.default}
          </Chip>
        )}
      </div>
      <p className="text-zinc-400 text-xs leading-relaxed">{field.description}</p>
    </div>
  );
}

interface ConfigReferenceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ConfigReferenceModal({ isOpen, onClose }: ConfigReferenceModalProps) {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      className="dark"
      size="3xl"
      scrollBehavior="inside"
    >
      <ModalContent>
        <ModalHeader className="text-white flex flex-col gap-0.5">
          <span>Config Reference</span>
          <span className="text-zinc-500 text-xs font-normal">
            All available <code className="text-violet-300">config.yaml</code> options
          </span>
        </ModalHeader>
        <ModalBody className="pb-6">
          <Accordion
            variant="splitted"
            className="gap-2 px-0"
            itemClasses={{
              base: "bg-zinc-900 border border-zinc-800 rounded-lg",
              title: "text-white text-sm font-medium",
              content: "pb-2",
              trigger: "py-3 px-4",
            }}
          >
            {SECTIONS.map((section) => (
              <AccordionItem
                key={section.title}
                title={section.title}
                subtitle={
                  section.yamlPath ? (
                    <code className="text-violet-400 text-xs font-mono">{section.yamlPath}</code>
                  ) : undefined
                }
              >
                {section.description && (
                  <p className="text-zinc-400 text-xs mb-3 px-1">{section.description}</p>
                )}
                <div className="px-1">
                  {section.fields.map((f) => (
                    <FieldRow key={f.key} field={f} />
                  ))}
                </div>
              </AccordionItem>
            ))}
          </Accordion>
        </ModalBody>
      </ModalContent>
    </Modal>
  );
}
