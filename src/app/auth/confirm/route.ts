import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

/**
 * Links in invitation and sign-in emails land here: /auth/confirm?token_hash=...&type=invite|email.
 *
 * Opening the link (GET) only shows a "Continue" button; the one-time code is used when the person presses it
 * (POST). Some email services open every link automatically to check it, and that used to spend the code before
 * the person ever clicked, so they then couldn't choose a password.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash") ?? "";
  const type = searchParams.get("type") ?? "";
  if (!tokenHash || !type) return NextResponse.redirect(`${request.nextUrl.origin}/login?error=link`);
  const invite = type === "invite";
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>Vansakhi</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#ecefe8;color:#1f2b23;font-family:system-ui,sans-serif;padding:1.5rem}
  main{max-width:24rem;width:100%;background:#fbfcf9;border:1px solid #d5dccf;border-radius:14px;padding:1.75rem;text-align:center}
  h1{font-family:Georgia,serif;font-weight:600;margin:0 0 .5rem;font-size:1.6rem}
  p{color:#5c6558;margin:0 0 1.25rem;line-height:1.5}
  button{width:100%;height:3rem;border:0;border-radius:999px;background:#264d30;color:#fff;font-size:1rem;font-weight:600;cursor:pointer}
</style></head>
<body><main>
  <h1>${invite ? "Welcome to Vansakhi" : "Sign in to Vansakhi"}</h1>
  <p>${invite ? "Press Continue, then choose your password. You'll use it with your email from now on." : "Press Continue to sign in."}</p>
  <form method="post">
    <input type="hidden" name="token_hash" value="${esc(tokenHash)}">
    <input type="hidden" name="type" value="${esc(type)}">
    <button type="submit">Continue</button>
  </form>
</main></body></html>`;
  return new NextResponse(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export async function POST(request: NextRequest) {
  const origin = request.nextUrl.origin;
  const form = await request.formData();
  const tokenHash = String(form.get("token_hash") ?? "");
  const type = String(form.get("type") ?? "") as EmailOtpType;
  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    // Invited people choose their own password first.
    if (!error) return NextResponse.redirect(type === "invite" ? `${origin}/account?welcome=1` : `${origin}/`, 303);
    console.error("email link:", error.message);
  }
  return NextResponse.redirect(`${origin}/login?error=link`, 303);
}
