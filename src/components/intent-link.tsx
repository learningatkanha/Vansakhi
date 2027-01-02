"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type ComponentProps } from "react";

/**
 * A link that starts loading its page when a finger or pointer comes to rest on it, instead of as soon as it scrolls
 * into view. On a page of 48 sighting cards, loading them all "just in case" sent dozens of requests at once, and the
 * one you actually tapped waited behind them.
 */
export function IntentLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter();
  const started = useRef(false);
  const warm = () => {
    if (started.current) return;
    started.current = true;
    router.prefetch(href);
  };
  return <Link href={href} prefetch={false} onPointerEnter={warm} onTouchStart={warm} onFocus={warm} {...rest} />;
}
