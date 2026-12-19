"use client";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, {
      method: init.method ?? (init.body ? "POST" : "GET"),
      headers: init.body ? { "content-type": "application/json" } : undefined,
      body: init.body ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("You're offline or the server can't be reached. Check your connection and try again.", 0);
  }
  const data = (await r.json().catch(() => ({}))) as { error?: string } & Record<string, unknown>;
  if (r.status === 401 && typeof window !== "undefined" && !path.startsWith("/api/auth")) {
    window.location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
  }
  if (!r.ok) throw new ApiError(data.error ?? `Request failed (${r.status})`, r.status, data);
  return data as T;
}

export function timeAgo(iso: string | number | Date) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.round(s / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

export function duration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${s % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function shortUrl(u: string) {
  try {
    const x = new URL(u);
    return (x.pathname + x.search).replace(/\/$/, "") || "/";
  } catch {
    return u;
  }
}

// Shared DTO types (mirror src/server/hub.ts)
export type ChannelKind = "WEB" | "WHATSAPP" | "MESSENGER" | "TIKTOK" | "PHONE";
export interface VisitorDto {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  channel: ChannelKind;
  country: string | null;
  city: string | null;
  browser: string | null;
  os: string | null;
  device: string | null;
  language: string | null;
  referrer: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  visits: number;
  notes: string | null;
  displayName: string;
}
export interface LiveDto {
  visitorId: string;
  url: string;
  title: string;
  since: number;
  pageSince: number;
  typing?: string;
}
export interface ConversationDto {
  id: string;
  channel: ChannelKind;
  status: "OPEN" | "SOLVED";
  assigneeId: string | null;
  aiActive: boolean;
  unread: number;
  lastMessage: string | null;
  lastMessageAt: string;
  createdAt: string;
  visitor: VisitorDto;
  online: boolean;
}
export interface MessageDto {
  id: string;
  conversationId: string;
  senderType: "VISITOR" | "AGENT" | "BOT" | "AI" | "SYSTEM";
  userId: string | null;
  author: string | null;
  body: string;
  createdAt: string;
  attachments?: { id: string; kind: "image" | "audio" | "video" | "file"; mime: string; name: string | null; size: number; t?: string }[];
}
export interface MeDto {
  user: { id: string; name: string; email: string; avatarColor: string; avatarUrl: string | null };
  role: "OWNER" | "AGENT";
  workspace: {
    id: string;
    name: string;
    websiteUrl: string | null;
    publicKey: string;
    installedAt: string | null;
    plan: "FREE" | "STARTER" | "GROWTH" | "PRO";
    subStatus: string;
    periodStart: string;
    usage: { conversations: number; conversationsLimit: number | null; ai: number; aiLimit: number };
  };
  agentsOnline: number;
  suspended: boolean;
  isSuperAdmin: boolean;
  aiConfigured: boolean;
  aiEnabled: boolean;
  features: { liveVisitors: boolean; pageHistory: boolean; typingPreview: boolean; copilot: boolean };
  appUrl: string;
}
