"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { api, ApiError, shortUrl, type ConversationDto, type LiveDto, type MeDto, type MessageDto, type VisitorDto } from "@/lib/client";

type Handler = (data: never) => void;

interface Ctx {
  me: MeDto;
  refreshMe: () => Promise<void>;
  socket: Socket | null;
  connected: boolean;
  liveCount: number;
  on: <T>(event: string, fn: (d: T) => void) => () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside provider");
  return c;
}

/** Subscribes to a realtime event for the lifetime of the component. */
export function useEvent<T>(event: string, fn: (d: T) => void) {
  const { on } = useApp();
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    return on<T>(event, (d) => ref.current(d));
  }, [event, on]);
}

function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.type = "sine";
    o.frequency.setValueAtTime(660, ctx.currentTime);
    o.frequency.setValueAtTime(990, ctx.currentTime + 0.09);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.1, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.3);
    o.start();
    o.stop(ctx.currentTime + 0.32);
  } catch {}
}

function notify(title: string, body: string, onClick?: () => void) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted" || document.hasFocus()) return;
  const n = new Notification(title, { body, icon: "/icon.svg", tag: title });
  n.onclick = () => {
    window.focus();
    onClick?.();
    n.close();
  };
}

export function AppProvider({ initial, children }: { initial: MeDto; children: React.ReactNode }) {
  const [me, setMe] = useState(initial);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [liveCount, setLiveCount] = useState(0);
  const handlers = useRef(new Map<string, Set<Handler>>());
  const router = useRouter();

  const on = useCallback(<T,>(event: string, fn: (d: T) => void) => {
    let set = handlers.current.get(event);
    if (!set) handlers.current.set(event, (set = new Set()));
    set.add(fn as Handler);
    return () => void set!.delete(fn as Handler);
  }, []);

  const refreshMe = useCallback(async () => {
    setMe(await api<MeDto>("/api/me"));
  }, []);

  useEffect(() => {
    const s = io("/agent", { transports: ["websocket", "polling"], withCredentials: true });
    const dispatch = (event: string, data: unknown) => handlers.current.get(event)?.forEach((h) => (h as (d: unknown) => void)(data));
    s.onAny(dispatch);
    s.on("connect", () => setConnected(true));
    s.on("disconnect", () => setConnected(false));
    s.on("connect_error", (e) => {
      setConnected(false);
      if (e.message === "unauthorized") router.push("/login");
    });
    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [router]);

  // Live visitor counter
  useEffect(() => {
    let alive = true;
    api<{ visitors: unknown[] }>("/api/visitors/live")
      .then((r) => alive && setLiveCount(r.visitors.length))
      .catch((e) => {
        // Free plan: the server still shares how many people are online.
        if (alive && e instanceof ApiError && typeof e.data.count === "number") setLiveCount(e.data.count);
      });
    const offOn = on("visitor:online", () => setLiveCount((n) => n + 1));
    const offOff = on("visitor:offline", () => setLiveCount((n) => Math.max(0, n - 1)));
    return () => {
      alive = false;
      offOn();
      offOff();
    };
  }, [on]);

  // Global notifications: new visitor + new message
  useEffect(() => {
    const offArrive = on<{ visitor: VisitorDto; live: LiveDto }>("visitor:arrived", (d) => {
      const where = d.live.title || shortUrl(d.live.url);
      toast(`New visitor${d.visitor.city ? ` from ${d.visitor.city}` : ""}`, {
        description: `${d.visitor.displayName} is viewing ${where}`,
        action: { label: "View", onClick: () => router.push(`/app/visitors?v=${d.visitor.id}`) },
      });
      notify("New visitor on your website", `${d.visitor.displayName} · ${where}`, () => router.push(`/app/visitors?v=${d.visitor.id}`));
      beep();
    });
    const offMsg = on<MessageDto>("message:new", (m) => {
      if (m.senderType !== "VISITOR") return;
      const inThisChat = location.pathname.startsWith("/app/inbox") && new URLSearchParams(location.search).get("c") === m.conversationId;
      if (inThisChat && document.hasFocus()) return;
      beep();
      notify("New message", m.body, () => router.push(`/app/inbox?c=${m.conversationId}`));
      if (!location.pathname.startsWith("/app/inbox")) {
        toast("New message", {
          description: m.body.slice(0, 120),
          action: { label: "Reply", onClick: () => router.push(`/app/inbox?c=${m.conversationId}`) },
        });
      }
    });
    const offToast = on<{ kind: string; text: string }>("toast", (t) => (t.kind === "error" ? toast.error(t.text) : toast(t.text)));
    const offConv = on<ConversationDto>("conversation:update", () => {});
    return () => {
      offArrive();
      offMsg();
      offToast();
      offConv();
    };
  }, [on, router]);

  return <AppCtx.Provider value={{ me, refreshMe, socket, connected, liveCount, on }}>{children}</AppCtx.Provider>;
}
