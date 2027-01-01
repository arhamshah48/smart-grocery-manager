"use client";

import { type ReactNode, useEffect, useRef } from "react";

interface Turnstile {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** Long enough to answer a question, should it ask one. */
const PATIENCE_MS = 60_000;

let loading: Promise<Turnstile> | undefined;
function loadTurnstile(): Promise<Turnstile> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("No Turnstile")));
    script.onerror = () => {
      loading = undefined;
      reject(new Error("Turnstile didn't load"));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * Checks that a person is filling in the form, when a key for it is set up. Otherwise it is nothing
 * at all. Put `captcha` in the form, and send `await token()` along: each one works once.
 */
export function useCaptcha(): { captcha: ReactNode; token: () => Promise<string | undefined> } {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const box = useRef<HTMLDivElement>(null);
  const state = useRef<{ widget?: string; token?: string; waiting: ((token?: string) => void)[] }>({
    waiting: [],
  });

  useEffect(() => {
    if (!siteKey) return;
    const current = state.current;
    let isGone = false;
    const answer = (token?: string) => {
      current.token = token;
      if (current.waiting.length === 0) return;
      current.token = undefined;
      for (const resolve of current.waiting.splice(0)) resolve(token);
    };
    loadTurnstile().then(
      (turnstile) => {
        if (isGone || !box.current) return;
        current.widget = turnstile.render(box.current, {
          sitekey: siteKey,
          appearance: "interaction-only",
          callback: answer,
          "expired-callback": () => (current.token = undefined),
          "error-callback": () => answer(undefined),
        });
      },
      () => answer(undefined),
    );
    return () => {
      isGone = true;
      if (current.widget) window.turnstile?.remove(current.widget);
      current.widget = undefined;
    };
  }, [siteKey]);

  const token = async () => {
    if (!siteKey) return undefined;
    const current = state.current;
    const ready =
      current.token ??
      (await new Promise<string | undefined>((resolve) => {
        current.waiting.push(resolve);
        setTimeout(() => resolve(undefined), PATIENCE_MS);
      }));
    current.token = undefined;
    // The server uses this one up, so the next try needs another.
    if (current.widget) window.turnstile?.reset(current.widget);
    return ready;
  };

  return { captcha: siteKey ? <div ref={box} className="empty:hidden" /> : null, token };
}
