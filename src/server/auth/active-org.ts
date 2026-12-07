import "server-only";
import { cookies } from "next/headers";
import { ACTIVE_ORG_COOKIE } from "@/server/auth/session";

export async function setActiveOrgCookie(orgId: string) {
  (await cookies()).set(ACTIVE_ORG_COOKIE, orgId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

export async function clearActiveOrgCookie() {
  (await cookies()).delete(ACTIVE_ORG_COOKIE);
}
