import { NextResponse } from "next/server";
import {
  recordAttributionStage,
  recordFirstVisit,
  sanitizeLandingPath,
  sanitizeUtmValue,
  type AttributionStage,
} from "@/lib/attribution";
import { resolveNotifyUserId } from "@/lib/notifyIdentity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_STAGES = new Set<AttributionStage>([
  "visit",
  "appstore_click",
  "onboarded",
  "push_enabled",
]);

/** POST { stage, userId, utmSource, utmMedium?, utmCampaign?, landingPath?, favoriteTeam? } */
export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const stage = typeof body.stage === "string" ? (body.stage as AttributionStage) : "visit";
  if (!ALLOWED_STAGES.has(stage)) {
    return NextResponse.json({ ok: false, error: "invalid_stage" }, { status: 400 });
  }

  const rawUserId =
    typeof body.userId === "string" ? body.userId : req.headers.get("x-ground-user-id");
  const userId = resolveNotifyUserId(rawUserId);
  if (!rawUserId || userId === "anonymous-web" || userId.length > 120) {
    return NextResponse.json({ ok: false, error: "invalid_user" }, { status: 400 });
  }

  const utmSource = sanitizeUtmValue(body.utmSource);
  const utmMedium = sanitizeUtmValue(body.utmMedium);
  const utmCampaign = sanitizeUtmValue(body.utmCampaign);
  const landingPath = sanitizeLandingPath(body.landingPath);
  const favoriteTeam = sanitizeUtmValue(body.favoriteTeam, 32);

  if (stage === "visit") {
    if (!utmSource) {
      return NextResponse.json({ ok: false, error: "missing_utm_source" }, { status: 400 });
    }
    const recorded = await recordFirstVisit({
      userId,
      utmSource,
      utmMedium,
      utmCampaign,
      landingPath,
    });
    return NextResponse.json({ ok: true, recorded });
  }

  await recordAttributionStage({
    userId,
    stage,
    favoriteTeam,
    utmSource,
    utmMedium,
    utmCampaign,
    landingPath,
  });

  return NextResponse.json({ ok: true });
}
