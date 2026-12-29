# TabBrief Server (Week 2 Backend)

Hono + TypeScript 백엔드 서버입니다. 다음 3가지 역할을 담당합니다:

1. **TabBrief Cloud 관리형 LLM 프록시 (`POST /v1/complete`)**
   - 무료 사용자: 일 3회 비교표 생성 (`briefSessionId` 기준 Map-Reduce 다중 호출을 1회로 중복 제거)
   - `pro_monthly` 구독자: 무제한 호출
   - OpenAI / Gemini / Anthropic 중 서버 환경 변수로 선택한 업스트림 모델 호출
2. **Lemon Squeezy 결제 · 라이선스 연동 (`/v1/billing/*`)**
   - `GET /v1/billing/status`: 현재 플랜, 일일 잔여 횟수, `client_id`가 자동 주입된 체크아웃 URL 반환
   - `POST /v1/billing/license/activate`: 라이선스 키 활성화 및 플랜 매핑
   - `POST /v1/billing/webhook`: `X-Signature` HMAC-SHA256 서명 검증 후 권한 자동 반영
3. **Notion OAuth 원클릭 내보내기 (`/v1/notion/*`)**
   - `GET /v1/notion/oauth/start` / `GET /v1/notion/oauth/callback`: OAuth 2.0 인증
   - `GET /v1/notion/status`, `POST /v1/notion/disconnect`, `GET /v1/notion/pages`, `POST /v1/notion/export`

---

## 1. 로컬 실행

```bash
cd server
npm install
cp .env.example .env
# .env에 LLM API 키, Lemon Squeezy, Notion 설정 입력
npm run dev
```

헬스 체크:

```bash
curl http://localhost:8787/health
```

테스트 및 빌드:

```bash
npm run typecheck
npm test
npm run build
```

---

## 2. 환경 변수 (`.env`)

| 변수명 | 필수 | 설명 |
| --- | --- | --- |
| `PORT` | 선택 | 기본값 `8787` |
| `PUBLIC_BASE_URL` | 배포 시 필수 | 서버 공개 HTTPS URL (예: `https://api.tabbrief.app`) |
| `SESSION_SECRET` | 배포 시 필수 | 32자 이상 랜덤 문자열 |
| `ALLOWED_ORIGINS` | 선택 | 기본 `*` (운영 시 `chrome-extension://<ID>` 등으로 제한 권장) |
| `MANAGED_LLM_PROVIDER` | 선택 | `openai` (기본) \| `gemini` \| `anthropic` |
| `MANAGED_LLM_MODEL` | 선택 | 기본 `gpt-4.1-mini` / `gemini-3.5-flash-lite` / `claude-3-5-haiku-latest` |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | 선택된 프로바이더 필수 | 관리형 프록시 업스트림 API 키 |
| `FREE_DAILY_LIMIT` | 선택 | 무료 일일 비교표 횟수 (기본 `3`) |
| `LEMONSQUEEZY_API_KEY` | 결제 시 필수 | Lemon Squeezy API 키 |
| `LEMONSQUEEZY_WEBHOOK_SECRET` | 결제 시 필수 | Webhook 서명 검증 시크릿 |
| `LEMONSQUEEZY_MONTHLY_VARIANT_ID` | 결제 시 필수 | Pro 월간 ($8/월) 상품 Variant ID |
| `LEMONSQUEEZY_LIFETIME_VARIANT_ID` | 결제 시 필수 | 평생 이용권 ($29, BYOK 무제한) 상품 Variant ID |
| `LEMONSQUEEZY_MONTHLY_CHECKOUT_URL` | 결제 시 필수 | 월간 체크아웃 URL |
| `LEMONSQUEEZY_LIFETIME_CHECKOUT_URL` | 결제 시 필수 | 평생 이용권 체크아웃 URL |
| `NOTION_CLIENT_ID` | Notion 시 필수 | Notion Public Integration OAuth Client ID |
| `NOTION_CLIENT_SECRET` | Notion 시 필수 | Notion Public Integration OAuth Client Secret |
| `NOTION_REDIRECT_URI` | 선택 | 기본 `${PUBLIC_BASE_URL}/v1/notion/oauth/callback` |
| `DATA_FILE_PATH` | 선택 | 로컬 JSON 영속화 경로 (예: `./data/tabbrief-store.json`) |

---

## 3. Lemon Squeezy 설정 가이드

1. Lemon Squeezy 대시보드에서 스토어를 생성합니다.
2. 상품(Product)과 Variant를 2개 생성합니다:
   - **Pro Monthly ($8/월)**: 구독형(Subscription), **Generate license keys** 활성화
   - **Pro Lifetime ($29 일회성)**: 단건 결제(One-time), **Generate license keys** 활성화
3. 각 Variant의 ID와 Checkout URL을 `.env`에 입력합니다.
4. **Settings → Webhooks**에서 새 Webhook을 추가합니다:
   - **Callback URL**: `https://<YOUR_SERVER_HOST>/v1/billing/webhook`
   - **Signing Secret**: `.env`의 `LEMONSQUEEZY_WEBHOOK_SECRET`에 동일하게 입력
   - **Events**: `order_created`, `subscription_created`, `subscription_updated`, `subscription_cancelled`, `subscription_expired`

---

## 4. Notion Public Integration 설정 가이드

1. [Notion My Integrations](https://www.notion.so/profile/integrations)에서 새 Integration을 생성합니다.
2. **Integration type**을 **Public**으로 설정합니다.
3. **Capabilities**에서 `Read content`, `Insert content`를 활성화합니다.
4. **OAuth Domain & URIs → Redirect URIs**에 다음 주소를 추가합니다:
   - 로컬 테스트: `http://localhost:8787/v1/notion/oauth/callback`
   - 운영 배포: `https://<YOUR_SERVER_HOST>/v1/notion/oauth/callback`
5. 발급된 `OAuth client ID`와 `OAuth client secret`을 `.env`에 입력합니다.

---

## 5. Cloud Run 배포 (Dockerfile 포함)

`server/Dockerfile`이 준비되어 있어 Google Cloud Run에 바로 배포할 수 있습니다.

> **참고 (다중 인스턴스 영속성)**: 현재 기본 저장소(`FileBackedMemoryStore`)는 단일 인스턴스/개발용 JSON 파일 백업 방식입니다. Cloud Run에서 오토스케일링(2개 이상 인스턴스)으로 운영할 때는 `TabBriefStore` 인터페이스를 Firestore 또는 PostgreSQL 구현체로 교체하는 것을 권장합니다.

```bash
# 1. 확장 프로그램 프로덕션 ZIP 빌드 시 배포된 백엔드 URL 주입
VITE_TABBRIEF_BACKEND_URL=https://<YOUR_CLOUD_RUN_URL> npm run package
```
