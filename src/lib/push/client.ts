"use client";

import { apiFetch } from "@/lib/api/client";
import { getVapidPublicKey } from "@/lib/env";

/**
 * Browser side of Web Push. Every function is safe to call on browsers without
 * push support: they report "unsupported" instead of throwing.
 */

export type PushStatus =
  | "loading"
  /** No service worker / Push API (older browsers, in-app browsers). */
  | "unsupported"
  /** iPhone/iPad Safari: push only works once ASKLY is added to the home screen. */
  | "needs-install"
  /** The server has no VAPID key, so push is switched off. */
  | "unconfigured"
  /** The person blocked notifications for this site in the browser. */
  | "denied"
  | "off"
  | "on";

const SW_URL = "/sw.js";

export function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS reports itself as a Mac, but with touch.
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const existing = await navigator.serviceWorker.getRegistration("/");
  return existing ?? navigator.serviceWorker.register(SW_URL, { scope: "/", updateViaCache: "none" });
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Works out what the notifications switch should show on this device. */
export async function getPushStatus(): Promise<PushStatus> {
  if (typeof window === "undefined") return "loading";
  if (!pushSupported()) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  if (!getVapidPublicKey()) return "unconfigured";
  if (Notification.permission === "denied") return "denied";
  const sub = await currentSubscription();
  return sub && Notification.permission === "granted" ? "on" : "off";
}

function save(sub: PushSubscription) {
  return apiFetch<{ subscribed: boolean }>("/api/push", { method: "POST", json: sub.toJSON() });
}

/**
 * Asks for permission and subscribes this device. Must be called from a click:
 * browsers only show the permission prompt in response to a user gesture.
 */
export async function enablePush(): Promise<{ ok: true } | { ok: false; status?: PushStatus; message: string }> {
  const key = getVapidPublicKey();
  if (!pushSupported() || !key) return { ok: false, message: "Notifications aren't available in this browser." };

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return permission === "denied"
      ? { ok: false, status: "denied", message: "Notifications are blocked. Allow them in your browser settings." }
      : { ok: false, message: "You didn't allow notifications." };
  }

  const reg = await registration();
  await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));

  const res = await save(sub);
  if (!res.ok) {
    // Don't leave a browser subscription the server doesn't know about.
    await sub.unsubscribe().catch(() => undefined);
    return { ok: false, message: res.error.message };
  }
  return { ok: true };
}

/** Stops notifications on this device (server row first, then the browser). */
export async function disablePush(): Promise<{ ok: true } | { ok: false; message: string }> {
  const sub = await currentSubscription();
  if (!sub) return { ok: true };
  const res = await apiFetch("/api/push", { method: "DELETE", json: { endpoint: sub.endpoint } });
  if (!res.ok && res.error.code !== "unauthorized") return { ok: false, message: res.error.message };
  await sub.unsubscribe().catch(() => undefined);
  return { ok: true };
}

/**
 * Re-links this device's subscription to whoever is signed in now, once per
 * browser session. Covers a second account signing in on the same browser.
 */
export async function resyncPush(): Promise<void> {
  if (sessionStorage.getItem("askly:push-synced")) return;
  const sub = await currentSubscription();
  if (!sub || Notification.permission !== "granted") return;
  const res = await save(sub);
  if (res.ok) sessionStorage.setItem("askly:push-synced", "1");
}

/** Call before signing out so the next person on this browser doesn't get your notifications. */
export async function forgetPushOnThisDevice(): Promise<void> {
  try {
    await disablePush();
  } catch {
    // Signing out must never be blocked by push cleanup.
  }
  sessionStorage.removeItem("askly:push-synced");
}
