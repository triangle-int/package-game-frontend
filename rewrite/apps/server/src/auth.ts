import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { emailOTP } from "better-auth/plugins/email-otp";
import { db } from "./db";
import * as schema from "./db/schema";
import { sendOtpEmail } from "./mail";

const apple =
  process.env.APPLE_CLIENT_ID && process.env.APPLE_CLIENT_SECRET
    ? {
        apple: {
          clientId: process.env.APPLE_CLIENT_ID,
          clientSecret: process.env.APPLE_CLIENT_SECRET,
          appBundleIdentifier: process.env.APPLE_APP_BUNDLE_IDENTIFIER,
        },
      }
    : {};

export const auth = betterAuth({
  baseURL: process.env.PUBLIC_URL ?? "http://localhost:3000",
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  trustedOrigins: [
    process.env.PUBLIC_URL ?? "http://localhost:3000",
    "http://localhost:5173",
    "https://play.packagegame.com",
    "https://appleid.apple.com",
  ],
  socialProviders: apple,
  plugins: [
    emailOTP({
      otpLength: 6,
      expiresIn: 600,
      async sendVerificationOTP({ email, otp }) {
        await sendOtpEmail(email, otp);
      },
    }),
  ],
});

export type Session = typeof auth.$Infer.Session;
