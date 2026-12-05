import * as webpush from "web-push";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { pushSubscription } from "./db/schema";

const publicKey = process.env.VAPID_PUBLIC_KEY;
const privateKey = process.env.VAPID_PRIVATE_KEY;
export const pushEnabled = Boolean(publicKey && privateKey);

if (pushEnabled) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? "mailto:admin@example.com", publicKey!, privateKey!);
} else {
  console.warn("[push] VAPID keys missing; run `bun run vapid` and set them in .env");
}

export const vapidPublicKey = publicKey ?? null;

type SubscriptionJSON = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function saveSubscription(userId: string, sub: SubscriptionJSON, userAgent: string | null) {
  await db
    .insert(pushSubscription)
    .values({ endpoint: sub.endpoint, userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent })
    .onConflictDoUpdate({
      target: pushSubscription.endpoint,
      set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent },
    });
}

export async function sendToUser(userId: string, payload: { title: string; body: string; url?: string }) {
  if (!pushEnabled) return { sent: 0, failed: 0 };
  const subs = await db.select().from(pushSubscription).where(eq(pushSubscription.userId, userId));
  let sent = 0;
  let failed = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(payload),
        { TTL: 3600 },
      );
      sent++;
    } catch (err: any) {
      failed++;
      // 404/410 mean the browser dropped this subscription.
      if (err?.statusCode === 404 || err?.statusCode === 410) {
        await db.delete(pushSubscription).where(eq(pushSubscription.endpoint, s.endpoint));
      } else {
        console.error("[push] send failed", err?.statusCode, err?.body ?? err);
      }
    }
  }
  return { sent, failed };
}
