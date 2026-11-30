import { NextResponse, type NextRequest } from "next/server";

const LANGUAGES = new Set(["ta", "hi", "en"]);

/**
 * Passes the prototype screen's language (?lang=) to the root layout as a request header,
 * so <html lang> is correct in the server-rendered HTML (before any script runs). Any
 * incoming header of the same name is replaced, and only known languages are passed on.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.delete("x-nv-lang");
  const lang = request.nextUrl.searchParams.get("lang");
  if (lang && LANGUAGES.has(lang)) headers.set("x-nv-lang", lang);
  // The journey at "/" is Tamil first: Tamil unless another language is chosen.
  else if (request.nextUrl.pathname === "/") headers.set("x-nv-lang", "ta");
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/", "/design/screens/:path*"],
};
