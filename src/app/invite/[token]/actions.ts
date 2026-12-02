"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { acceptInvite } from "@/lib/invites";
import { HttpError } from "@/lib/session";

/** Choose a password with an invite link, then sign in. */
export async function acceptInviteAction(token: string, password: string): Promise<{ error?: string }> {
  const pw = z.string().min(10).max(256).safeParse(password);
  if (!pw.success) return { error: "Use a password of at least 10 characters." };
  try {
    const email = await acceptInvite(z.string().max(100).parse(token), pw.data);
    await auth.api.signInEmail({ body: { email, password: pw.data }, headers: await headers() });
    return {};
  } catch (e) {
    if (e instanceof HttpError) return { error: e.message };
    console.error(e);
    return { error: "Something went wrong. Try again." };
  }
}
