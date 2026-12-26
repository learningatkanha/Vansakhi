"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { useTabClick } from "./tab-history";

const LINKS = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/journal", label: "Journal" },
  { href: "/adda", label: "Adda" },
  { href: "/curiosity", label: "Curiosity" },
];

/** `reviewWaiting` is set (a number) only for researchers and admins: it adds the Review link. */
export function NavLinks({ reviewWaiting = null, reportsWaiting = 0 }: { reviewWaiting?: number | null; reportsWaiting?: number }) {
  const pathname = usePathname();
  const tabClick = useTabClick();
  // Admin only, and only while something waits: reported items and held photos.
  const links = [
    ...LINKS,
    ...(reviewWaiting === null ? [] : [{ href: "/review", label: "Review" }]),
    ...(reportsWaiting > 0 ? [{ href: "/admin/reports", label: "Reports" }] : []),
  ];
  // On a phone, keep the open tab in view in the scrolling row (Review and Reports sit past the screen's edge).
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    nav.current?.querySelector<HTMLElement>("[aria-current='page']")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [pathname]);
  return (
    // On a phone the tabs can be wider than the screen: they scroll sideways inside the bar, not the whole page.
    <nav ref={nav} className="flex h-full min-w-0 flex-1 items-stretch gap-1 overflow-x-auto [scrollbar-width:none] sm:gap-4 [&::-webkit-scrollbar]:hidden">
      {links.map(({ href, label }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={(e) => tabClick(e, href)}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center whitespace-nowrap border-b-[3px] px-1.5 text-sm transition-colors ${
              active ? "border-forest-600 font-semibold text-ink" : "border-transparent text-muted hover:text-ink"
            }`}
          >
            {label}
            {href === "/admin/reports" ? (
              <span className="ml-1 rounded-full bg-red-100 px-1.5 text-xs font-semibold text-red-800">{reportsWaiting}</span>
            ) : null}
            {href === "/review" && reviewWaiting ? (
              <span className="ml-1 rounded-full bg-meadow-50 px-1.5 text-xs font-semibold text-meadow-800">{reviewWaiting}</span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
