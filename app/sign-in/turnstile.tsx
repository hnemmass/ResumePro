"use client";

/** Cloudflare's bot check. Its answer works once: remount to get another. */

import Script from "next/script";
import { useEffect, useRef, useState } from "react";

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Options = {
  sitekey: string;
  size: "flexible";
  theme: "light";
  callback: (token: string) => void;
  "expired-callback": () => void;
  "error-callback": () => void;
};

declare global {
  interface Window {
    turnstile?: {
      render: (element: HTMLElement, options: Options) => string;
      remove: (widget: string) => void;
    };
  }
}

type Props = {
  siteKey: string;
  /** Null when there is no answer to send yet, or no longer. */
  onToken: (token: string | null) => void;
  onUnavailable: () => void;
};

export function Turnstile({ siteKey, onToken, onUnavailable }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const { turnstile } = window;
    if (!ready || !turnstile || !box.current) return;
    const widget = turnstile.render(box.current, {
      sitekey: siteKey,
      size: "flexible",
      theme: "light",
      callback: onToken,
      "expired-callback": () => onToken(null),
      "error-callback": onUnavailable,
    });
    return () => {
      turnstile.remove(widget);
      onToken(null);
    };
  }, [ready, siteKey, onToken, onUnavailable]);

  return (
    <>
      {/* `onLoad` too: a copy mounted while the script loads gets no `onReady`. */}
      <Script
        src={SCRIPT}
        onLoad={() => setReady(true)}
        onReady={() => setReady(true)}
        onError={onUnavailable}
      />
      {/* The widget's height, so the button does not move when it appears. */}
      <div ref={box} className="min-h-[65px]" />
    </>
  );
}
