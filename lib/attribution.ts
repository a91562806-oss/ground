import { prisma } from "@/lib/prisma";

/**
 * 유입 측정 (First-Touch Attribution)
 *
 *  - 사용자가 ?utm_source=... 링크로 처음 들어오면 UserAttribution 에 1회 기록 (기존 기록은 덮어쓰지 않음).
 *  - 이후 소개 페이지 App Store 클릭, 온보딩 완료(팀 선택), 알림 허용 단계를 같은 userId 로 이어서 기록한다.
 *  - 측정 실패가 앱 동작을 막으면 안 되므로 모든 기록 함수는 예외를 삼킨다.
 */

export type AttributionStage = "visit" | "appstore_click" | "onboarded" | "push_enabled";

export type UtmInput = {
  utmSource: string;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  landingPath?: string | null;
};

let ready: Promise<void> | null = null;

export function ensureAttributionTable(): Promise<void> {
  ready ??= (async () => {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "UserAttribution" (
        "userId" TEXT PRIMARY KEY,
        "utmSource" TEXT NOT NULL,
        "utmMedium" TEXT,
        "utmCampaign" TEXT,
        "landingPath" TEXT,
        "favoriteTeam" TEXT,
        "firstVisitedAt" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "appStoreClickedAt" TIMESTAMPTZ,
        "onboardedAt" TIMESTAMPTZ,
        "pushEnabledAt" TIMESTAMPTZ,
        "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "UserAttribution_firstVisitedAt_idx" ON "UserAttribution" ("firstVisitedAt")`
    );
    await prisma.$executeRawUnsafe(
      `CREATE INDEX IF NOT EXISTS "UserAttribution_source_campaign_idx" ON "UserAttribution" ("utmSource", "utmCampaign")`
    );
  })().catch((err) => {
    ready = null;
    throw err;
  });
  return ready;
}

export function sanitizeUtmValue(raw: unknown, maxLen = 64): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

export function sanitizeLandingPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  return trimmed.slice(0, 120);
}

/** 첫 방문 UTM 기록 — 이미 기록된 userId 는 최초 유입을 보존한다 */
export async function recordFirstVisit(input: UtmInput & { userId: string }): Promise<boolean> {
  try {
    await ensureAttributionTable();
    const n = await prisma.$executeRawUnsafe(
      `INSERT INTO "UserAttribution" ("userId", "utmSource", "utmMedium", "utmCampaign", "landingPath")
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT ("userId") DO NOTHING`,
      input.userId,
      input.utmSource,
      input.utmMedium ?? null,
      input.utmCampaign ?? null,
      input.landingPath ?? null
    );
    return n > 0;
  } catch (err) {
    console.warn("[attribution] recordFirstVisit failed:", (err as Error).message);
    return false;
  }
}

/** 유입 이후 단계 기록 (스토어 클릭 / 온보딩 완료 / 알림 허용) */
export async function recordAttributionStage(input: {
  userId: string;
  stage: AttributionStage;
  favoriteTeam?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  landingPath?: string | null;
}): Promise<void> {
  try {
    await ensureAttributionTable();
    if (input.utmSource) {
      await recordFirstVisit({
        userId: input.userId,
        utmSource: input.utmSource,
        utmMedium: input.utmMedium ?? null,
        utmCampaign: input.utmCampaign ?? null,
        landingPath: input.landingPath ?? null,
      });
    }
    if (input.stage === "visit") return;

    const team = sanitizeUtmValue(input.favoriteTeam, 32);
    if (input.stage === "appstore_click") {
      await prisma.$executeRawUnsafe(
        `UPDATE "UserAttribution"
            SET "appStoreClickedAt" = COALESCE("appStoreClickedAt", now()),
                "updatedAt" = now()
          WHERE "userId" = $1`,
        input.userId
      );
    } else if (input.stage === "onboarded") {
      await prisma.$executeRawUnsafe(
        `UPDATE "UserAttribution"
            SET "onboardedAt" = COALESCE("onboardedAt", now()),
                "favoriteTeam" = COALESCE($2, "favoriteTeam"),
                "updatedAt" = now()
          WHERE "userId" = $1`,
        input.userId,
        team
      );
    } else if (input.stage === "push_enabled") {
      await prisma.$executeRawUnsafe(
        `UPDATE "UserAttribution"
            SET "pushEnabledAt" = COALESCE("pushEnabledAt", now()),
                "onboardedAt" = COALESCE("onboardedAt", now()),
                "favoriteTeam" = COALESCE($2, "favoriteTeam"),
                "updatedAt" = now()
          WHERE "userId" = $1`,
        input.userId,
        team
      );
    }
  } catch (err) {
    console.warn("[attribution] recordAttributionStage failed:", (err as Error).message);
  }
}

/** 푸시 구독 API에서 호출 — 이미 UTM 이 기록된 사용자라면 알림 허용 시각을 채운다 */
export async function markAttributionPushEnabled(
  userId: string,
  favoriteTeam?: string | null
): Promise<void> {
  if (!userId || userId === "anonymous" || userId === "anonymous-web") return;
  await recordAttributionStage({
    userId,
    stage: "push_enabled",
    favoriteTeam: favoriteTeam ?? null,
  });
}

export type AttributionCampaignRow = {
  utmSource: string;
  utmCampaign: string;
  visited: number;
  appStoreClicked: number;
  onboarded: number;
  pushEnabled: number;
};

export type AttributionMediumRow = {
  utmSource: string;
  utmMedium: string;
  visited: number;
  appStoreClicked: number;
  onboarded: number;
  pushEnabled: number;
};

export type AttributionRecentRow = {
  userId: string;
  utmSource: string;
  utmMedium: string | null;
  utmCampaign: string | null;
  favoriteTeam: string | null;
  appStoreClicked: boolean;
  onboarded: boolean;
  pushEnabled: boolean;
  firstVisitedAt: string;
};

/** 최근 N일 — 출처·팀 캠페인별 유입 → 스토어 이동 / 온보딩 → 알림 허용 집계 (어드민용) */
export async function getAttributionSummary(days = 30): Promise<{
  totals: { visited: number; appStoreClicked: number; onboarded: number; pushEnabled: number };
  byCampaign: AttributionCampaignRow[];
  byMedium: AttributionMediumRow[];
  recent: AttributionRecentRow[];
}> {
  await ensureAttributionTable();
  const since = new Date(Date.now() - days * 86400_000);

  const [campaignRows, mediumRows, recentRows] = await Promise.all([
    prisma.$queryRawUnsafe<
      Array<{
        utmSource: string;
        utmCampaign: string;
        visited: bigint;
        appStoreClicked: bigint;
        onboarded: bigint;
        pushEnabled: bigint;
      }>
    >(
      `SELECT "utmSource",
              COALESCE("utmCampaign", '(미지정)') AS "utmCampaign",
              COUNT(*) AS "visited",
              COUNT("appStoreClickedAt") AS "appStoreClicked",
              COUNT("onboardedAt") AS "onboarded",
              COUNT("pushEnabledAt") AS "pushEnabled"
         FROM "UserAttribution"
        WHERE "firstVisitedAt" >= $1
        GROUP BY "utmSource", COALESCE("utmCampaign", '(미지정)')
        ORDER BY "visited" DESC, "pushEnabled" DESC`,
      since
    ),
    prisma.$queryRawUnsafe<
      Array<{
        utmSource: string;
        utmMedium: string;
        visited: bigint;
        appStoreClicked: bigint;
        onboarded: bigint;
        pushEnabled: bigint;
      }>
    >(
      `SELECT "utmSource",
              COALESCE("utmMedium", '(미지정)') AS "utmMedium",
              COUNT(*) AS "visited",
              COUNT("appStoreClickedAt") AS "appStoreClicked",
              COUNT("onboardedAt") AS "onboarded",
              COUNT("pushEnabledAt") AS "pushEnabled"
         FROM "UserAttribution"
        WHERE "firstVisitedAt" >= $1
        GROUP BY "utmSource", COALESCE("utmMedium", '(미지정)')
        ORDER BY "visited" DESC`,
      since
    ),
    prisma.$queryRawUnsafe<
      Array<{
        userId: string;
        utmSource: string;
        utmMedium: string | null;
        utmCampaign: string | null;
        favoriteTeam: string | null;
        appStoreClickedAt: Date | null;
        onboardedAt: Date | null;
        pushEnabledAt: Date | null;
        firstVisitedAt: Date;
      }>
    >(
      `SELECT "userId", "utmSource", "utmMedium", "utmCampaign", "favoriteTeam",
              "appStoreClickedAt", "onboardedAt", "pushEnabledAt", "firstVisitedAt"
         FROM "UserAttribution"
        WHERE "firstVisitedAt" >= $1
        ORDER BY "firstVisitedAt" DESC
        LIMIT 20`,
      since
    ),
  ]);

  const byCampaign: AttributionCampaignRow[] = campaignRows.map((r) => ({
    utmSource: r.utmSource,
    utmCampaign: r.utmCampaign,
    visited: Number(r.visited),
    appStoreClicked: Number(r.appStoreClicked),
    onboarded: Number(r.onboarded),
    pushEnabled: Number(r.pushEnabled),
  }));

  const byMedium: AttributionMediumRow[] = mediumRows.map((r) => ({
    utmSource: r.utmSource,
    utmMedium: r.utmMedium,
    visited: Number(r.visited),
    appStoreClicked: Number(r.appStoreClicked),
    onboarded: Number(r.onboarded),
    pushEnabled: Number(r.pushEnabled),
  }));

  const totals = byCampaign.reduce(
    (acc, r) => ({
      visited: acc.visited + r.visited,
      appStoreClicked: acc.appStoreClicked + r.appStoreClicked,
      onboarded: acc.onboarded + r.onboarded,
      pushEnabled: acc.pushEnabled + r.pushEnabled,
    }),
    { visited: 0, appStoreClicked: 0, onboarded: 0, pushEnabled: 0 }
  );

  const recent: AttributionRecentRow[] = recentRows.map((r) => ({
    userId: r.userId,
    utmSource: r.utmSource,
    utmMedium: r.utmMedium,
    utmCampaign: r.utmCampaign,
    favoriteTeam: r.favoriteTeam,
    appStoreClicked: Boolean(r.appStoreClickedAt),
    onboarded: Boolean(r.onboardedAt),
    pushEnabled: Boolean(r.pushEnabledAt),
    firstVisitedAt: r.firstVisitedAt.toISOString(),
  }));

  return { totals, byCampaign, byMedium, recent };
}
