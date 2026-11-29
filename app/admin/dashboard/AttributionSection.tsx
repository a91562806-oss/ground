import {
  getAttributionSummary,
  type AttributionCampaignRow,
  type AttributionMediumRow,
} from "@/lib/attribution";
import { TEAMS } from "@/lib/teams";

const SOURCE_LABEL: Record<string, string> = {
  practice: "예매 연습 사이트",
  "postseason-practice": "예매 연습 (구링크)",
};

const MEDIUM_LABEL: Record<string, string> = {
  result: "연습 끝 화면",
  banner: "홈 배너",
  badge: "하단 배지",
};

function labelSource(source: string): string {
  return SOURCE_LABEL[source] ?? source;
}

function labelCampaign(campaign: string): string {
  if (campaign === "(미지정)") return "(미지정)";
  const team = TEAMS.find((t) => t.id === campaign);
  return team ? team.name : campaign;
}

function labelMedium(medium: string): string {
  return MEDIUM_LABEL[medium] ?? medium;
}

function pct(num: number, den: number): string {
  if (den <= 0) return "–";
  return `${((num / den) * 100).toFixed(1)}%`;
}

function FunnelTable({
  title,
  rows,
  keyLabel,
}: {
  title: string;
  rows: Array<{
    key: string;
    label: string;
    visited: number;
    appStoreClicked: number;
    onboarded: number;
    pushEnabled: number;
  }>;
  keyLabel: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
      <p className="text-sm font-semibold text-white">{title}</p>
      {rows.length === 0 ? (
        <p className="mt-2 text-xs text-slate-500">아직 기록 없음</p>
      ) : (
        <table className="mt-2 w-full text-xs">
          <thead className="text-slate-400">
            <tr>
              <th className="py-1 text-left font-normal">{keyLabel}</th>
              <th className="py-1 text-right font-normal">첫 방문</th>
              <th className="py-1 text-right font-normal">스토어 클릭</th>
              <th className="py-1 text-right font-normal">가입(온보딩)</th>
              <th className="py-1 text-right font-normal">알림 허용</th>
              <th className="py-1 text-right font-normal">알림 전환율</th>
            </tr>
          </thead>
          <tbody className="text-slate-200">
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-white/5">
                <td className="py-1.5">{r.label}</td>
                <td className="py-1.5 text-right tabular-nums">{r.visited}</td>
                <td className="py-1.5 text-right tabular-nums">{r.appStoreClicked}</td>
                <td className="py-1.5 text-right tabular-nums">{r.onboarded}</td>
                <td className="py-1.5 text-right tabular-nums">{r.pushEnabled}</td>
                <td className="py-1.5 text-right font-semibold tabular-nums text-white">
                  {pct(r.pushEnabled, r.visited)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default async function AttributionSection() {
  let data: Awaited<ReturnType<typeof getAttributionSummary>> | null = null;
  let error: string | null = null;
  try {
    data = await getAttributionSummary(30);
  } catch (err) {
    error = (err as Error).message;
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/60 p-5">
      <h2 className="text-lg font-semibold tracking-tight text-white">유입 측정 (최근 30일)</h2>
      <p className="mt-1 text-xs text-slate-400">
        외부 링크(예: 예매 연습 사이트의 ?utm_source=practice&amp;utm_campaign=팀)로 처음 들어온
        사용자를 기준으로 스토어 이동·온보딩·알림 허용까지 이어서 셉니다.
      </p>
      {error ? <p className="mt-3 text-xs text-amber-300">불러오기 실패: {error}</p> : null}
      {data ? (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-3">
              <p className="text-[11px] text-slate-400">첫 방문</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-white">{data.totals.visited}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-3">
              <p className="text-[11px] text-slate-400">스토어 버튼 클릭</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-white">
                {data.totals.appStoreClicked}{" "}
                <span className="text-xs font-normal text-slate-400">
                  ({pct(data.totals.appStoreClicked, data.totals.visited)})
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-3">
              <p className="text-[11px] text-slate-400">웹 온보딩 완료</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-white">
                {data.totals.onboarded}{" "}
                <span className="text-xs font-normal text-slate-400">
                  ({pct(data.totals.onboarded, data.totals.visited)})
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-3">
              <p className="text-[11px] text-slate-400">알림 허용</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-emerald-300">
                {data.totals.pushEnabled}{" "}
                <span className="text-xs font-normal text-slate-400">
                  ({pct(data.totals.pushEnabled, data.totals.visited)})
                </span>
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
            <FunnelTable
              title="출처 · 팀 캠페인별"
              keyLabel="출처 / 팀"
              rows={data.byCampaign.map((r: AttributionCampaignRow) => ({
                key: `${r.utmSource}::${r.utmCampaign}`,
                label: `${labelSource(r.utmSource)} · ${labelCampaign(r.utmCampaign)}`,
                visited: r.visited,
                appStoreClicked: r.appStoreClicked,
                onboarded: r.onboarded,
                pushEnabled: r.pushEnabled,
              }))}
            />
            <FunnelTable
              title="위치(매체)별"
              keyLabel="출처 / 위치"
              rows={data.byMedium.map((r: AttributionMediumRow) => ({
                key: `${r.utmSource}::${r.utmMedium}`,
                label: `${labelSource(r.utmSource)} · ${labelMedium(r.utmMedium)}`,
                visited: r.visited,
                appStoreClicked: r.appStoreClicked,
                onboarded: r.onboarded,
                pushEnabled: r.pushEnabled,
              }))}
            />
          </div>

          {data.recent.length > 0 ? (
            <div className="mt-3 rounded-xl border border-white/10 bg-slate-950/60 p-3">
              <p className="text-sm font-semibold text-white">최근 유입 (최대 20명)</p>
              <ul className="mt-2 space-y-1 text-xs text-slate-300">
                {data.recent.map((row) => (
                  <li key={row.userId} className="flex flex-wrap items-center gap-2">
                    <span className="w-24 shrink-0 text-slate-500">
                      {new Date(row.firstVisitedAt).toLocaleString("ko-KR", {
                        timeZone: "Asia/Seoul",
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span className="shrink-0 text-slate-200">{labelSource(row.utmSource)}</span>
                    <span className="shrink-0 text-slate-400">
                      {row.utmCampaign ? labelCampaign(row.utmCampaign) : "(팀 미지정)"}
                      {row.utmMedium ? ` · ${labelMedium(row.utmMedium)}` : ""}
                    </span>
                    <span className="ml-auto flex items-center gap-1.5 text-[11px]">
                      {row.appStoreClicked ? (
                        <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-sky-300">스토어</span>
                      ) : null}
                      {row.onboarded ? (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-300">온보딩</span>
                      ) : null}
                      {row.pushEnabled ? (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-emerald-300">알림허용</span>
                      ) : null}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
