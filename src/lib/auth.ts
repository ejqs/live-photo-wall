import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { createAccessControl } from "better-auth/plugins/access";
import { organization } from "better-auth/plugins/organization";
import { defaultStatements, ownerAc } from "better-auth/plugins/organization/access";
import { db } from "@/db";
import * as schema from "@/db/schema";

export type Role = "owner" | "admin" | "moderator";

/**
 * Roles on an organization's team. Our own checks (src/lib/session.ts) decide what each role may do
 * in the app; these only matter to the plugin's own endpoints, which we don't expose (see `hooks`).
 */
const ac = createAccessControl(defaultStatements);
const roles = { owner: ownerAc, admin: ac.newRole({}), moderator: ac.newRole({}) };

export const auth = betterAuth({
  appName: "Live Photo Wall",
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    // Accounts are created by the owner on the Team page (or on first run), never by public sign-up.
    disableSignUp: true,
    minPasswordLength: 10,
    maxPasswordLength: 256,
    revokeSessionsOnPasswordReset: true,
  },
  user: {
    additionalFields: {
      eventId: { type: "string", required: false, input: false },
      platformAdmin: { type: "boolean", required: false, defaultValue: false, input: false },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
    cookieCache: { enabled: true, maxAge: 300 },
  },
  rateLimit: {
    enabled: process.env.NODE_ENV === "production",
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
    },
  },
  trustedOrigins: process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean),
  advanced: {
    cookiePrefix: "lpw",
    ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
  },
  hooks: {
    // Teams are managed in the app (/admin and /account/team), never through the plugin's HTTP routes:
    // block them for browsers. Server code still calls them through auth.api.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.request && ctx.path.startsWith("/organization")) throw new APIError("NOT_FOUND");
    }),
  },
  plugins: [
    organization({
      ac,
      roles,
      creatorRole: "owner",
      // a platform admin creates organizations on /admin
      allowUserToCreateOrganization: false,
      disableOrganizationDeletion: true,
    }),
    nextCookies(),
  ],
});

export type Session = typeof auth.$Infer.Session;
