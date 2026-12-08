import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { getDatabase } from "@/db";
import { account, session, user, verification } from "@/db/schema";

let authInstance: ReturnType<typeof createAuth> | undefined;

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;

  if (!secret || secret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET harus diatur dengan minimal 32 karakter.");
  }
  if (!baseURL) {
    throw new Error("BETTER_AUTH_URL belum diatur.");
  }

  return betterAuth({
    baseURL,
    secret,
    database: drizzleAdapter(getDatabase(), {
      provider: "pg",
      schema: { user, session, account, verification },
      transaction: false,
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
  });
}

export function getAuth() {
  authInstance ??= createAuth();
  return authInstance;
}
