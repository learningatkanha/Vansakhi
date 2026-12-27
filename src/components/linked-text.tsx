import type { ReactNode } from "react";

export const LINK = /(https?:\/\/[^\s<>"]+|www\.[^\s<>"]+|(?:doi:\s?)?10\.\d{4,9}\/[^\s<>"]+)/gi;

/** Where a link written in the text goes: as written, https:// added to www., and DOIs on doi.org. */
export function linkHref(shown: string) {
  if (/^https?:/i.test(shown)) return shown;
  if (/^www\./i.test(shown)) return `https://${shown}`;
  return `https://doi.org/${shown.replace(/^doi:\s?/i, "")}`;
}

/** The links in a text, in order, without a full stop or bracket caught at the end. */
export function linksIn(text: string) {
  return [...text.matchAll(LINK)].map((m) => m[0].replace(/[.,;:)\]]+$/, ""));
}

/**
 * A line of text with its links made tappable: full web addresses, ones starting with www., and DOIs
 * ("doi:10.1146/…" or a bare "10.1146/…", which open on doi.org). A full stop or bracket at the end stays text.
 */
export function Linked({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LINK)) {
    const raw = m[0];
    const shown = raw.replace(/[.,;:)\]]+$/, "");
    const at = m.index ?? 0;
    out.push(text.slice(last, at));
    const href = linkHref(shown);
    out.push(
      <a key={at} href={href} target="_blank" rel="noopener noreferrer" className="text-forest-700 underline">
        {shown}
      </a>,
    );
    last = at + shown.length;
  }
  out.push(text.slice(last));
  return <>{out}</>;
}
