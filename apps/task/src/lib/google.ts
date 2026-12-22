import "server-only";
import { getSetting, setSetting, type GoogleTokens } from "./settings";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CAL_API = "https://www.googleapis.com/calendar/v3";

export const GOOGLE_SCOPES = [
  "openid",
  "email",
  "profile",
  // đọc danh sách lịch + đọc/ghi sự kiện
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events",
];

/** Quyền gửi thư bằng Gmail: chỉ xin khi Chủ bấm "Cho phép gửi email" trong Cài đặt. */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.send";

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function appUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function redirectUri() {
  return `${appUrl()}/api/auth/google/callback`;
}

export function buildAuthUrl(state: string, forceConsent: boolean, gmail = false) {
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: [...GOOGLE_SCOPES, ...(gmail ? [GMAIL_SCOPE] : [])].join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    state,
    // "consent" để Google trả refresh token (cần cho đồng bộ lịch khi bạn không mở app).
    prompt: forceConsent ? "consent" : "select_account",
  });
  return `${AUTH_URL}?${params}`;
}

type TokenResponse = {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  id_token?: string;
  scope?: string;
};

export async function exchangeCode(code: string): Promise<TokenResponse> {
  const res = await fetch(TOKEN_URL, {
    signal: AbortSignal.timeout(10_000),
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) throw new Error(`Google từ chối mã đăng nhập (${res.status})`);
  return res.json();
}

/**
 * id_token nhận trực tiếp từ máy chủ Google qua HTTPS (không qua trình duyệt),
 * nên chỉ cần đọc phần nội dung để lấy email.
 */
export function emailFromIdToken(idToken: string | undefined): { email: string; verified: boolean } | null {
  if (!idToken) return null;
  try {
    const payload = JSON.parse(Buffer.from(idToken.split(".")[1], "base64url").toString("utf8"));
    if (typeof payload.email !== "string") return null;
    return { email: payload.email.toLowerCase(), verified: payload.email_verified === true };
  } catch {
    return null;
  }
}

export class GoogleNotConnectedError extends Error {
  constructor() {
    super("Chưa kết nối Google Calendar");
  }
}

/** Lấy access token còn hạn, tự làm mới bằng refresh token khi cần. */
export async function getAccessToken(): Promise<string> {
  const tokens = await getSetting("google");
  if (!tokens?.refreshToken) throw new GoogleNotConnectedError();
  if (tokens.accessToken && tokens.expiresAt && tokens.expiresAt - Date.now() > 60_000) {
    return tokens.accessToken;
  }
  const res = await fetch(TOKEN_URL, {
    signal: AbortSignal.timeout(10_000),
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: tokens.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    if (body.includes("invalid_grant")) {
      // Người dùng đã thu hồi quyền: cần kết nối lại.
      throw new GoogleNotConnectedError();
    }
    throw new Error(`Không làm mới được token Google (${res.status})`);
  }
  const data = (await res.json()) as TokenResponse;
  const next: GoogleTokens = {
    ...tokens,
    accessToken: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  await setSetting("google", next);
  return data.access_token;
}

export class GoogleApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function calFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getAccessToken();
  const res = await fetch(`${CAL_API}${path}`, {
    signal: AbortSignal.timeout(10_000),
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
  });
  if (res.status === 204) return undefined as T;
  if (!res.ok) {
    throw new GoogleApiError(res.status, `Google Calendar lỗi ${res.status}: ${await res.text()}`);
  }
  return res.json() as Promise<T>;
}

// ---- Kiểu dữ liệu Calendar API (chỉ phần app dùng) ----
export type GCalDate = { date?: string; dateTime?: string; timeZone?: string };
export type GCalEvent = {
  id: string;
  status: "confirmed" | "tentative" | "cancelled";
  summary?: string;
  description?: string;
  location?: string;
  start?: GCalDate;
  end?: GCalDate;
  updated?: string;
  htmlLink?: string;
  extendedProperties?: { private?: Record<string, string> };
};
export type GCalEventInput = Omit<GCalEvent, "id" | "status" | "updated" | "htmlLink">;
export type GCalCalendar = { id: string; summary: string; primary?: boolean; accessRole: string; backgroundColor?: string };

export async function listCalendars(): Promise<GCalCalendar[]> {
  const data = await calFetch<{ items: GCalCalendar[] }>("/users/me/calendarList?minAccessRole=writer");
  return data.items ?? [];
}

export async function listEvents(
  calendarId: string,
  opts: { timeMin: string; timeMax: string; updatedMin?: string },
): Promise<GCalEvent[]> {
  const out: GCalEvent[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      singleEvents: "true",
      showDeleted: "true",
      maxResults: "250",
      timeMin: opts.timeMin,
      timeMax: opts.timeMax,
    });
    if (opts.updatedMin) params.set("updatedMin", opts.updatedMin);
    if (pageToken) params.set("pageToken", pageToken);
    const data = await calFetch<{ items: GCalEvent[]; nextPageToken?: string }>(
      `/calendars/${encodeURIComponent(calendarId)}/events?${params}`,
    );
    out.push(...(data.items ?? []));
    pageToken = data.nextPageToken;
  } while (pageToken);
  return out;
}

export function insertEvent(calendarId: string, body: GCalEventInput) {
  return calFetch<GCalEvent>(`/calendars/${encodeURIComponent(calendarId)}/events`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function updateEvent(calendarId: string, eventId: string, body: GCalEventInput) {
  return calFetch<GCalEvent>(
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    { method: "PATCH", body: JSON.stringify(body) },
  );
}

export async function deleteEvent(calendarId: string, eventId: string) {
  try {
    await calFetch<void>(
      `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      { method: "DELETE" },
    );
  } catch (err) {
    // Đã bị xoá trên lịch rồi thì coi như xong.
    if (err instanceof GoogleApiError && (err.status === 404 || err.status === 410)) return;
    throw err;
  }
}

// ---- Gmail: gửi thư từ tài khoản Google đã kết nối ----

export class GmailNotAllowedError extends Error {
  constructor() {
    super("Chưa cho phép gửi email. Vào Cài đặt › Chung, bấm \"Cho phép gửi email\" rồi thử lại.");
  }
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);

/** Thư MIME (UTF-8) dạng base64url cho Gmail API. */
export function buildMime(m: { to: string; subject: string; text: string; fromName?: string; from?: string }) {
  const body = b64(m.text.replace(/\r?\n/g, "\r\n"))
    .match(/.{1,76}/g)!
    .join("\r\n");
  const lines = [
    m.from ? `From: ${m.fromName ? `${encodeHeader(m.fromName)} ` : ""}<${m.from}>` : null,
    `To: ${m.to}`,
    `Subject: ${encodeHeader(m.subject)}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    body,
  ].filter((l) => l !== null);
  return Buffer.from(lines.join("\r\n"), "utf8").toString("base64url");
}

export async function sendGmail(m: { to: string; subject: string; text: string; fromName?: string }) {
  const tokens = await getSetting("google");
  if (!tokens?.refreshToken) throw new GoogleNotConnectedError();
  if (!tokens.canSendMail) throw new GmailNotAllowedError();
  const token = await getAccessToken();
  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    signal: AbortSignal.timeout(15_000),
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ raw: buildMime({ ...m, from: tokens.email }) }),
  });
  if (res.status === 401 || res.status === 403) throw new GmailNotAllowedError();
  if (!res.ok) throw new GoogleApiError(res.status, `Gmail lỗi ${res.status}: ${await res.text()}`);
  return (await res.json()) as { id: string };
}
