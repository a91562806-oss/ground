# GROUND

**내 팀을 위한 극단적 편파 알림.** KBO 10개 구단 중 응원팀 하나만 편드는 야구 알림 앱.

득점, 선발 라인업, 경기 전 프리뷰, 경기 결과를 응원팀 시점의 말투로 알려 준다. 말투는 사용자가 고른다 (담백한 해설위원, 골수팬, 열혈 캐스터, 호랑이 감독, 일론 머스크).

- 웹: https://ground-alpha.vercel.app (운영)
- iOS 앱: App Store "GROUND" (Capacitor로 운영 웹을 띄운다)

## 주요 기능

| 화면 | 내용 |
|---|---|
| 오늘 | 오늘 경기를 입장권 모양 티켓으로 (절취선, 찢긴 반쪽에 점수, 승/패 도장). 프리뷰·경기 리포트, 득점 기록 타임라인, 선발 라인업, 하이라이트, 결과 티켓 공유. 경기 없는 날은 다음 경기, 비시즌엔 시즌 패스 |
| 일정 | 월별 일정, 우리 팀 경기는 티켓 줄로 |
| 순위 | 정규시즌 순위표, 포스트시즌 대진표 |
| MY | 응원팀, 알림 종류와 말투 설정 |
| 알림 | 득점(말투별 AI 문구), 선발투수, 프리뷰, 경기 결과, 하이라이트. iOS 잠금 화면 실시간 점수(Live Activity), 홈 화면 위젯 |

## 스택

- Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion
- Prisma + PostgreSQL (Neon)
- Vercel (배포, 크론)
- Capacitor (iOS, Android)
- 알림: Web Push(VAPID), APNs, FCM, Live Activity
- Anthropic Claude API: 프리뷰, 경기 리포트, 득점 알림 문구, 뉴스 분류
- 경기 데이터: KBO 공식 기록 우선, 네이버 스포츠 보조
- 공유 이미지: `next/og`

## 실행

```bash
npm install
cp .env.local.example .env.local   # 필요한 키 채우기
npm run dev
```

http://localhost:3000 을 모바일 크기(390×844)로 연다. 키가 비어 있으면 해당 기능만 꺼지고 앱은 뜬다.

```bash
npx tsc --noEmit -p .   # 타입 체크
npm run build           # 빌드 확인
npx cap sync && npx cap open ios   # iOS 앱 빌드 준비
```

## 환경 변수 (이름만)

값은 저장소에 넣지 않는다. Vercel 환경 변수와 로컬 `.env.local`(gitignore)에만 둔다.

| 변수 | 용도 |
|---|---|
| `POSTGRES_PRISMA_URL`, `POSTGRES_URL` | DB 연결 (Vercel Neon 연동이 넣어 줌) |
| `APP_ENV`, `NEXT_PUBLIC_APP_ENV` | 실행 환경. `alpha`면 실제 푸시 발송과 크론이 막힌다 |
| `ANTHROPIC_API_KEY` | AI 문구 생성. 하루 예산 가드는 `lib/llmBudget.ts` |
| `VAPID_*`, `APNS_*`, Firebase 관련 | 알림 발송 |
| `CRON_SECRET` | 크론 호출 인증 |
| `ADMIN_SECRET`, `ADMIN_DASHBOARD_PASSWORD` | 어드민 대시보드 접근 |

## 배포 흐름

1. `staging` 브랜치에 푸시 → Vercel 미리보기 배포 + Neon `preview/staging` DB 브랜치에서 확인
2. 문제없으면 `main`에 합치기 → 운영 배포
3. KBO 경기 중에는 `main` 배포를 하지 않는다

## 문서

- `PRODUCT.md`: 제품 방향
- `DESIGN.md`: 디자인 시스템 ("직관 티켓")
- `GEMINI.md`: AI 코딩 도우미 작업 규칙
- `docs/HANDOFF.md`: 현재 상태와 남은 일
