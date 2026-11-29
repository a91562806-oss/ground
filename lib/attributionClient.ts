"use client";

import { getOrCreateNotifyUserId } from "@/lib/webPushClient";
import type { AttributionStage } from "@/lib/attribution";

const FIRST_UTM_STORAGE_KEY = "ground-first-utm";
const SENT_STAGE_PREFIX = "ground-attr-sent:";

export type StoredUtm = {
  utmSource: string;
  utmMedium: string | null;
  utmCampaign: string | null;
  landingPath: string;
  capturedAt: string;
};

function cleanParam(raw: string | null, maxLen = 64): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

export function readStoredFirstUtm(): StoredUtm | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(FIRST_UTM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredUtm>;
    if (!parsed || typeof parsed.utmSource !== "string" || !parsed.utmSource) return null;
    return {
      utmSource: parsed.utmSource,
      utmMedium: typeof parsed.utmMedium === "string" ? parsed.utmMedium : null,
      utmCampaign: typeof parsed.utmCampaign === "string" ? parsed.utmCampaign : null,
      landingPath: typeof parsed.landingPath === "string" ? parsed.landingPath : "/",
      capturedAt: typeof parsed.capturedAt === "string" ? parsed.capturedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function sendAttributionPayload(payload: Record<string, unknown>, preferBeacon = false): void {
  const body = JSON.stringify(payload);
  if (preferBeacon && typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
    try {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/attribution", blob)) return;
    } catch {
      // fall through to fetch
    }
  }
  void fetch("/api/attribution", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => undefined);
}

/**
 * 첫 방문 UTM 캡처 — 주소에 utm_source 가 있고 아직 저장된 최초 유입이 없을 때만 저장·전송한다.
 */
export function captureFirstUtmFromUrl(): StoredUtm | null {
  if (typeof window === "undefined") return null;
  const existing = readStoredFirstUtm();
  if (existing) {
    // 저장은 됐지만 전송이 누락된 경우 1회 재전송
    try {
      if (!localStorage.getItem(`${SENT_STAGE_PREFIX}visit`)) {
        localStorage.setItem(`${SENT_STAGE_PREFIX}visit`, "1");
        sendAttributionPayload({
          stage: "visit",
          userId: getOrCreateNotifyUserId(),
          utmSource: existing.utmSource,
          utmMedium: existing.utmMedium,
          utmCampaign: existing.utmCampaign,
          landingPath: existing.landingPath,
        });
      }
    } catch {
      // ignore
    }
    return existing;
  }

  const params = new URLSearchParams(window.location.search);
  const utmSource = cleanParam(params.get("utm_source"));
  if (!utmSource) return null;

  const utm: StoredUtm = {
    utmSource,
    utmMedium: cleanParam(params.get("utm_medium")),
    utmCampaign: cleanParam(params.get("utm_campaign")),
    landingPath: window.location.pathname.slice(0, 120) || "/",
    capturedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(FIRST_UTM_STORAGE_KEY, JSON.stringify(utm));
    localStorage.setItem(`${SENT_STAGE_PREFIX}visit`, "1");
  } catch {
    // 스토리지를 못 써도 서버 기록은 시도
  }

  sendAttributionPayload({
    stage: "visit",
    userId: getOrCreateNotifyUserId(),
    utmSource: utm.utmSource,
    utmMedium: utm.utmMedium,
    utmCampaign: utm.utmCampaign,
    landingPath: utm.landingPath,
  });

  return utm;
}

/**
 * 저장된 최초 UTM 이 있는 사용자만 다음 단계(스토어 클릭, 온보딩 완료, 알림 허용)를 기록한다.
 */
export function reportAttributionStage(
  stage: Exclude<AttributionStage, "visit">,
  favoriteTeam?: string | null
): void {
  if (typeof window === "undefined") return;
  const utm = readStoredFirstUtm() ?? captureFirstUtmFromUrl();
  if (!utm) return;

  sendAttributionPayload(
    {
      stage,
      userId: getOrCreateNotifyUserId(),
      favoriteTeam: favoriteTeam ?? null,
      utmSource: utm.utmSource,
      utmMedium: utm.utmMedium,
      utmCampaign: utm.utmCampaign,
      landingPath: utm.landingPath,
    },
    stage === "appstore_click"
  );
}
