import { join, normalize } from "node:path";
import { auth } from "./auth";
import { saveSubscription, sendToUser, vapidPublicKey } from "./push";

const port = Number(process.env.PORT ?? 3000);
const webRoot = process.env.WEB_ROOT ?? join(import.meta.dir, "../../web/build");

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

async function requireUser(req: Request) {
  const s = await auth.api.getSession({ headers: req.headers });
  return s?.user ?? null;
}

// Serves the built PWA; unknown paths fall back to index.html (SPA).
async function serveStatic(pathname: string) {
  const safe = normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  const file = Bun.file(join(webRoot, safe));
  if (safe !== "/" && (await file.exists())) {
    const headers: Record<string, string> = {};
    if (safe === "/service-worker.js") headers["Cache-Control"] = "no-cache";
    if (safe.startsWith("/_app/immutable/")) headers["Cache-Control"] = "public, max-age=31536000, immutable";
    return new Response(file, { headers });
  }
  // Missing files (e.g. an old hashed chunk) get a real 404, not the app shell.
  if (safe.startsWith("/_app/") || /\.[a-z0-9]+$/i.test(safe)) return new Response("Not found", { status: 404 });
  return new Response(Bun.file(join(webRoot, "index.html")), { headers: { "Cache-Control": "no-cache" } });
}

const server = Bun.serve({
  port,
  hostname: process.env.HOST ?? "0.0.0.0",
  routes: {
    "/api/health": () => json({ ok: true }),

    "/api/push/vapid": () => json({ publicKey: vapidPublicKey }),

    "/api/push/subscribe": {
      POST: async (req) => {
        const user = await requireUser(req);
        if (!user) return json({ error: "unauthorized" }, 401);
        const sub = (await req.json()) as any;
        if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) return json({ error: "bad subscription" }, 400);
        await saveSubscription(user.id, sub, req.headers.get("user-agent"));
        return json({ ok: true });
      },
    },

    // Simulates a truck arriving: the server pushes after `delay` seconds,
    // the same way real arrivals will be pushed from the job queue.
    "/api/push/test": {
      POST: async (req) => {
        const user = await requireUser(req);
        if (!user) return json({ error: "unauthorized" }, 401);
        const { delay = 10 } = (await req.json().catch(() => ({}))) as { delay?: number };
        const seconds = Math.min(Math.max(Number(delay) || 0, 0), 300);
        setTimeout(() => {
          sendToUser(user.id, {
            title: "Truck arrived 🚚",
            body: `Your test delivery arrived after ${seconds}s.`,
            url: "/",
          }).then((r) => console.log(`[push] test for ${user.email}:`, r));
        }, seconds * 1000);
        return json({ ok: true, seconds });
      },
    },

    "/api/auth/*": (req) => auth.handler(req),
  },
  fetch(req) {
    return serveStatic(new URL(req.url).pathname);
  },
});

console.log(`Package spike server on http://${server.hostname}:${server.port}`);
