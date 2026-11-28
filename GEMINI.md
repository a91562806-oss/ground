# GROUND: 작업 규칙 (AI 코딩 도우미용)

이 파일은 이 저장소에서 일하는 AI(Gemini, Claude 등)가 **매번 먼저 읽는 규칙**이다.
현재 상태와 남은 일은 `docs/HANDOFF.md`를 본다.

## 이 앱은 무엇인가
- KBO 10개 구단 중 **응원팀 하나만 편드는 "극단적 편파 알림"** 앱
- 득점, 선발, 프리뷰, 경기 결과를 응원팀 시점의 말투로 알린다. 말투 5종: 담백한 해설위원, 골수팬, 열혈 캐스터, 호랑이 감독, 일론 머스크
- 웹(Next.js)이 본체. iOS 앱은 Capacitor로 운영 웹을 띄운다. 웹을 배포하면 앱 화면도 바로 바뀌고, 아이콘·스플래시·위젯·네이티브 설정만 앱 재빌드가 필요하다.

## 스택
- Next.js 16 (app router), TypeScript, Tailwind, framer-motion
- Prisma + Postgres (Neon, Vercel 연동 프로젝트 `neon-yellow-blanket`)
- Vercel 배포 (운영 주소: https://ground-alpha.vercel.app). 이름에 alpha가 들어가지만 **이게 운영**이다.
- 알림: Web Push(VAPID), iOS APNs, Android FCM, Live Activity
- LLM: Anthropic API (프리뷰, 경기 리포트, 득점 알림 문구, 뉴스 분류). 하루 예산 가드는 `lib/llmBudget.ts`
- 경기 데이터: KBO 공식 엔드포인트 우선 (`lib/kboOfficial.ts`, `lib/score/kboLineScore.ts`), 네이버는 보조

## 절대 규칙
1. **크론을 고치지 않는다.** `app/api/cron/**` 라우트 파일과 `vercel.json`의 크론 스케줄은 건드리지 않는다. 필요하면 lib 쪽에서 해결한다.
2. **사용자에게 가는 알림·메시지는 사람 확인 없이 보내지 않는다.** 테스트는 어드민의 "내 폰 테스트"로만 한다.
3. **비밀값을 코드, 커밋, 문서에 넣지 않는다.** 이 저장소는 **공개**다. 어드민 비번은 Vercel 환경변수 `ADMIN_DASHBOARD_PASSWORD`, 키는 `ADMIN_SECRET`에 있다. 값을 출력하거나 옮기지 않는다.
4. **비용 한도:** Claude API 월 $10 이하, 데이터·서버 월 10만 원 이하
5. **경기 중에는 배포하지 않는다.** KBO 경기 시간(평일 18:30, 주말 14:00·17:00 전후~종료)에 `main` 푸시 금지
6. **네이버 IP 차단을 우회하지 않는다.** 네이버는 Vercel 요청을 막는다. 우회하지 말고 KBO 공식 소스를 쓴다.
7. **홍보물·이미지에 구단 로고, 유니폼, 실제 선수 얼굴을 쓰지 않는다.** "공식"이라고 쓰지 않는다.
8. 사용자 숫자, 매출, GTM 내부 수치는 이 저장소에 쓰지 않는다 (공개 저장소).

## 작업 흐름
- `staging` 브랜치에 먼저 푸시 → Vercel 미리보기 https://ground-git-staging-han-6930s-projects.vercel.app 에서 확인 → `main`에 합쳐서 운영 반영
- 미리보기는 Vercel 로그인 보호가 걸려 있다. CLI로는 `vercel curl <경로> --deployment <url>`
- 스테이징은 Neon 브랜치 `preview/staging`(운영 데이터 복사본)을 쓴다. 미리보기 배포에서는 실제 푸시가 막혀 있고(`NEXT_PUBLIC_APP_ENV=alpha`), 크론도 안 돈다.
- 커밋 메시지는 한국어로, "무엇이 사용자에게 어떻게 바뀌는지"를 쓴다.

## 자주 쓰는 명령
```bash
npm run dev                       # 로컬 개발
npx tsc --noEmit -p .             # 타입 체크
npm run build                     # 빌드 확인
npx cap sync && npx cap open ios  # iOS 앱 빌드 준비
```
- 로컬 `.env.local`에는 DB 주소가 없다 (의도적). DB가 필요한 테스트는 스테이징에서 하거나, 가짜 prisma를 `globalThis.__ground_prisma__`에 넣는다 (`scripts/preview-test.ts` 참고).

## 디자인
- 콘셉트 "직관 티켓": 오늘 경기를 입장권처럼 (절취선, 찢긴 반쪽, 승/패 도장)
- 글꼴: Pretendard(본문), Barlow Condensed(숫자, `font-num`)
- 구단 색은 `lib/clubTheme.ts` 한 곳에서. CSS 변수 `--club-*`, 시스템 색 `--sys-*`
- 자세한 규칙은 `DESIGN.md`, 제품 방향은 `PRODUCT.md`

## 주의할 함정
- 공유 이미지(next/og, Satori)는 woff2를 못 읽는다. woff 또는 ttf만 쓴다.
- Neon 콘솔에 오래된 "Ground" 프로젝트가 따로 있다. **실제 DB는 `neon-yellow-blanket`**
- Capacitor 설정은 `capacitor.config.ts`만 커밋한다 (`ios/App/App/capacitor.config.json`은 gitignore).
