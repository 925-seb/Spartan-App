/** Runtime configuration. Every value can be overridden with an environment variable. */
const list = (v: string | undefined) =>
  (v ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

export interface AppConfig {
  baseUrl: string;
  databasePath: string;
  /** F-4: only this domain may register. */
  allowedEmailDomain: string;
  /** F-4: verification links expire after this many hours. */
  tokenTtlHours: number;
  /** F-8: orientation sign-up links close after this many days. */
  orientationWindowDays: number;
  /** F-1: interest boundary for a matching profile. */
  minInterests: number;
  maxInterests: number;
  sessionTtlHours: number;
  /** Role assignment: verified @sjsu.edu accounts listed here get elevated roles. */
  adminEmails: string[];
  leaderEmails: string[];
  /** Secret used to key anonymous rating hashes (F-5). */
  ratingSecret: string;
  smtpUrl?: string;
  mailFrom: string;
  /** Campus SSO (OIDC). Off until SJSU IT grants access; email tokens are the fallback. */
  sso: { enabled: boolean; issuer?: string; clientId?: string; clientSecret?: string };
  secureCookies: boolean;
  /** Reviewer sign-in with a made-up email and password. Off unless DEMO_LOGIN=true. */
  demo: { enabled: boolean; email: string; password: string };
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const env = process.env;
  return {
    baseUrl: env.BASE_URL ?? env.RENDER_EXTERNAL_URL ?? "http://localhost:3000",
    databasePath: env.DATABASE_PATH ?? "spartan-app.db",
    allowedEmailDomain: (env.ALLOWED_EMAIL_DOMAIN ?? "sjsu.edu").toLowerCase(),
    tokenTtlHours: Number(env.TOKEN_TTL_HOURS ?? 24),
    orientationWindowDays: Number(env.ORIENTATION_WINDOW_DAYS ?? 14),
    minInterests: 1,
    maxInterests: 10,
    sessionTtlHours: Number(env.SESSION_TTL_HOURS ?? 24 * 7),
    adminEmails: list(env.ADMIN_EMAILS),
    leaderEmails: list(env.LEADER_EMAILS),
    ratingSecret: env.RATING_SECRET ?? "dev-only-change-me",
    smtpUrl: env.SMTP_URL || undefined,
    mailFrom: env.MAIL_FROM ?? "Spartan App <no-reply@spartan-app.local>",
    sso: {
      enabled: env.SSO_ENABLED === "true",
      issuer: env.SSO_ISSUER,
      clientId: env.SSO_CLIENT_ID,
      clientSecret: env.SSO_CLIENT_SECRET,
    },
    secureCookies: env.NODE_ENV === "production",
    demo: {
      enabled: env.DEMO_LOGIN === "true",
      email: (env.DEMO_EMAIL ?? "demo@spartanapp.test").toLowerCase(),
      password: env.DEMO_PASSWORD ?? "SpartanDemo2026!",
    },
    ...overrides,
  };
}
