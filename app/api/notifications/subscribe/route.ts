import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureNotifyUser, resolveNotifyUserId } from "@/lib/notifyIdentity";
import { getVapidPublicKey } from "@/lib/webPushServer";
import { resolveServerAppEnv } from "@/lib/appEnv";
import { resolveStoredCasterStyle } from "@/lib/notifications/casterStyle";
import { markAttributionPushEnabled } from "@/lib/attribution";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type SubscribeBody = {
  subscription?: {
    endpoint?: string;
    expirationTime?: number | null;
    keys?: {
      p256dh?: string;
      auth?: string;
    };
  };
  topics?: {
    pitcher?: boolean;
    preGame?: boolean;
    postGame?: boolean;
    highlight?: boolean;
    score?: boolean;
    livePitcherChange?: boolean;
    liveStrikeout?: boolean;
    liveHomeRun?: boolean;
    casterStyle?: string;
  };
  favoriteTeam?: string;
};

type PushTopicFlags = {
  pitcher: boolean;
  preGame: boolean;
  postGame: boolean;
  highlight: boolean;
  score: boolean;
  livePitcherChange: boolean;
  liveStrikeout: boolean;
  liveHomeRun: boolean;
  appEnv: "production" | "alpha" | "development";
};

function normalizeTopics(input: SubscribeBody["topics"]): PushTopicFlags {
  const toEnabledByDefault = (value: boolean | undefined) => (value === false ? false : true);
  const appEnv = resolveServerAppEnv();
  return {
    pitcher: toEnabledByDefault(input?.pitcher),
    preGame: toEnabledByDefault(input?.preGame),
    postGame: toEnabledByDefault(input?.postGame),
    highlight: toEnabledByDefault(input?.highlight),
    score: toEnabledByDefault(input?.score),
    livePitcherChange: toEnabledByDefault(input?.livePitcherChange),
    liveStrikeout: toEnabledByDefault(input?.liveStrikeout),
    liveHomeRun: toEnabledByDefault(input?.liveHomeRun),
    appEnv,
  };
}

export async function GET() {
  return NextResponse.json({
    ok: true,
    vapidPublicKey: getVapidPublicKey(),
  });
}

export async function POST(req: Request) {
  const userId = resolveNotifyUserId(req.headers.get("x-ground-user-id"));

  let body: SubscribeBody;
  try {
    body = (await req.json()) as SubscribeBody;
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  const sub = body.subscription;
  const endpoint = sub?.endpoint?.trim();
  const p256dh = sub?.keys?.p256dh?.trim();
  const auth = sub?.keys?.auth?.trim();
  if (!endpoint || !p256dh || !auth) {
    return NextResponse.json(
      { ok: false, error: "invalid_subscription" },
      { status: 400 }
    );
  }

  await ensureNotifyUser(userId, { favoriteTeam: body.favoriteTeam ?? null });
  const expiration =
    typeof sub?.expirationTime === "number" && Number.isFinite(sub.expirationTime)
      ? new Date(sub.expirationTime)
      : null;

  const existing = await prisma.pushSubscription.findUnique({ where: { endpoint }, select: { topics: true } });
  const topics = {
    ...normalizeTopics(body.topics),
    ...resolveStoredCasterStyle(body.topics?.casterStyle, existing?.topics),
  };

  const userAgent = req.headers.get("user-agent") ?? undefined;
  const saved = await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: {
      userId,
      p256dh,
      auth,
      expirationTime: expiration,
      enabled: true,
      topics,
      userAgent,
      lastSeenAt: new Date(),
    },
    create: {
      userId,
      endpoint,
      p256dh,
      auth,
      expirationTime: expiration,
      enabled: true,
      topics,
      userAgent,
      lastSeenAt: new Date(),
    },
  });

  void markAttributionPushEnabled(userId, body.favoriteTeam ?? null).catch(() => undefined);

  return NextResponse.json({
    ok: true,
    subscriptionId: saved.id,
  });
}
