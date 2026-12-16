import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function signOut(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const supabase = await createClient();
  await supabase.auth.signOut();
  const reason = searchParams.get("reason");
  return NextResponse.redirect(`${origin}/login${reason ? `?error=${encodeURIComponent(reason)}` : ""}`, { status: 303 });
}

export const GET = signOut;
export const POST = signOut;
