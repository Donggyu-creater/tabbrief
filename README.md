# 🗂️ TabBrief — 열어둔 탭 20개를 1장짜리 비교표로 뚝딱 정리해 주는 크롬 도우미

> **"인터넷 창을 20개나 열어뒀는데… 도대체 뭐가 제일 좋은지 한눈에 보고 싶어!"**
>
> **TabBrief**는 크롬(Chrome) 브라우저에 여러 개 열어둔 웹사이트를 한 번에 읽어서, **누구나 보기 쉬운 1장짜리 비교표와 추천 요약**으로 정리해 주는 확장 프로그램이에요.

---

## 🤔 이게 어떤 프로그램인가요? (3초 만에 이해하기)

상상해 보세요!
새 운동화나 학용품을 사려고 인터넷 창(탭)을 15개나 열어뒀어요.
- 1번 창: 가격 5만 원, 무료 배송
- 2번 창: 가격 4만 5천 원, 배송비 3천 원
- 3번 창: 할인 중인데 색상이 1개뿐…

창을 이리저리 왔다 갔다 하면서 노트에 적기 귀찮죠?
**TabBrief 버튼만 딱 누르면**, AI 도우미가 열어둔 창들을 대신 꼼꼼히 읽고 아래처럼 한 번에 정리해 줘요!

1. **한 줄 결론 (요약)**: "가성비는 A가 최고, 기능이 많은 건 B가 좋아요!"
2. **한눈에 보는 비교표**: 가격 · 장점 · 단점 · 특징을 깔끔한 표로 정리
3. **원래 위치로 순간이동 (`↗` 버튼)**: "이 가격 진짜 맞아?" 싶을 때 `↗` 버튼을 누르면 **원래 웹사이트의 그 문장에 형광펜이 칠해진 채로** 바로 이동해요!

---

## ✨ 주요 기능 (할 수 있는 일)

| 기능 | 쉬운 설명 |
| --- | --- |
| **📑 여러 탭 한꺼번에 고르기** | 지금 열려 있는 탭 중에서 비교하고 싶은 것만 체크박스로 콕콕 골라요. (크롬 탭 그룹별 선택도 가능!) |
| **🎯 맞춤 비교 모드 4가지** | `자동 감지`, `SaaS · 툴`, `쇼핑 · 제품`, `기술 문서` 중 고르면 그에 딱 맞는 표 제목을 만들어 줘요. |
| **💬 궁금한 질문 추가하기** | "무료로 쓸 수 있어?", "배송비가 얼마야?"처럼 내가 꼭 비교하고 싶은 기준을 직접 적을 수 있어요. |
| **⚡ 똑똑한 속도 조절** | 탭이 적을 때는 빠르게 한 번에 정리하고, 탭이 12개를 넘으면 2단계로 나눠서 꼼꼼하게 정리해요. |
| **📋 원클릭 복사 & 저장** | 만든 표를 **Notion 페이지(OAuth 원클릭)**, **Markdown**, **리치 표(구글 문서·스프레드시트 바로 붙여넣기)**, **CSV(엑셀 파일)**로 한 번에 내보낼 수 있어요. |
| **☁️ 키 없이 바로 체험 (TabBrief Cloud)** | AI API 키가 없어도 **하루 3회 무료**로 바로 써볼 수 있고, Pro 월간($8/월) 또는 평생 이용권($29, BYOK 무제한)으로 업그레이드할 수 있어요. |
| **🕒 자동 기록 보관함** | 창을 닫아도 이전에 만든 비교표가 브라우저에 안전하게 저장되어 언제든 다시 볼 수 있어요. |
| **🌏 한국어 · 영어 지원** | 버튼 한 번으로 한국어/영어를 바꿀 수 있고, 영어 웹사이트 10개를 한국어 표로 정리받을 수도 있어요. |

---

## 🧭 어려운 용어 아주 쉽게 풀기

- **크롬 확장 프로그램 (Chrome Extension)**: 크롬 브라우저에 붙이는 작은 미니 앱이에요.
- **사이드패널 (Side Panel)**: 크롬 화면 오른쪽에 책갈피처럼 나란히 열리는 작은 창이에요. 원래 보던 사이트를 가리지 않고 표를 볼 수 있어요.
- **BYOK (Bring Your Own Key)**: "내 AI 열쇠(API 키)를 직접 넣어서 쓴다"는 뜻이에요. OpenAI(ChatGPT), Anthropic(Claude), Google Gemini 중 내가 가진 열쇠를 넣으면 **중간 서버를 거치지 않고 바로 연결**돼서 빠르고 안전해요.
- **TabBrief Cloud**: AI API 키가 없는 분들을 위해 백엔드 서버가 대신 AI를 호출해 주는 모드예요 (무료 일 3회 / Pro $8 월간 무제한).
- **CSV 파일**: 엑셀(Excel)이나 구글 스프레드시트에서 바로 열 수 있는 표 파일이에요.

---

## 🚀 내 컴퓨터 크롬에 설치해서 써보기 (따라 하기)

### 준비물
- **Git** (또는 GitHub에서 ZIP 다운로드)
- **Node.js** (버전 20 이상)
- **크롬(Chrome) 브라우저**
- **AI API 키 1개** (BYOK 모드 사용 시) 또는 **TabBrief 백엔드 서버 실행** (Cloud 모드 / Notion 연동 시)

### 1단계: 코드 내려받고 확장 프로그램 만들기
터미널(Windows 명령 프롬프트 `CMD` / PowerShell / macOS 터미널)을 열고 아래 4줄을 그대로 복사해서 실행해요.

```bash
git clone https://github.com/Donggyu-creater/tabbrief.git
cd tabbrief
npm install
npm run build
```

> **팁**: `cd tabbrief`로 프로젝트 폴더 안에 들어가야 `package.json`을 찾을 수 있어요.

### 2단계: 크롬에 불러오기
1. 크롬 주소창에 `chrome://extensions` 를 입력하고 엔터를 눌러요.
2. 오른쪽 위에 있는 **개발자 모드(Developer mode)** 스위치를 켜요.
3. 왼쪽 위에 나타나는 **압축해제된 확장 프로그램을 로드합니다(Load unpacked)** 버튼을 눌러요.
4. 방금 만들어진 **`tabbrief\dist` 폴더**를 선택하면 설치 끝! 🎉

### 3단계: 사용해 보기
1. 비교하고 싶은 웹사이트를 크롬 탭에 여러 개 띄워 놓아요.
2. 크롬 오른쪽 위 도구 모음에서 **TabBrief 아이콘**을 클릭해요.
3. **설정(Settings)** 탭에서 **BYOK(내 API 키)**를 입력하거나, **TabBrief Cloud** 모드를 선택해요.
4. **비교(Compare)** 탭으로 돌아와서 탭을 고르고 **`비교표 생성`** 버튼을 누르면 끝!
   - *(처음 한 번만 "열린 탭의 글자를 읽어도 될까요?"라고 크롬이 물어봐요. **허용**을 눌러 주세요!)*
5. 결과가 나오면 **Notion 버튼**을 눌러 워크스페이스를 연결하고 원하는 페이지 아래에 표를 바로 저장할 수 있어요.

---

## 🔑 AI API 키 어디서 발급받고 확인하나요?

TabBrief의 BYOK 모드에서는 아래 3곳 중 **마음에 드는 1곳**의 API 키만 있으면 바로 쓸 수 있어요.
처음 무료로 빠르게 시험해 보고 싶다면 **Google Gemini**를 추천해요!

| AI 서비스 | 발급 페이지 | 키 생김새 | 한눈에 보는 특징 |
| --- | --- | --- | --- |
| **Google Gemini** (입문 추천) | [Google AI Studio](https://aistudio.google.com/apikey) | `AIza...` | 구글 계정 로그인 → **API 키 만들기** 클릭하면 무료 티어로 바로 사용 가능 |
| **OpenAI (ChatGPT)** | [OpenAI Platform](https://platform.openai.com/api-keys) | `sk-proj-...` | 로그인 → **Create new secret key** 클릭 (Billing에서 소액 크레딧 충전 필요) |
| **Anthropic (Claude)** | [Anthropic Console](https://console.anthropic.com/settings/keys) | `sk-ant-...` | 로그인 → **Create Key** 클릭 (Billing에서 크레딧 충전 필요) |

> **알아두면 좋은 팁**
> - **이미 발급한 키는 다시 안 보여요**: 보안 때문에 키는 처음 만들 때 한 번만 전체가 표시돼요. 잃어버렸다면 기존 키를 지우고 **새 키를 하나 더 만들면** 됩니다.
> - **구독과 API는 별개예요**: ChatGPT Plus나 Claude Pro 월 구독과는 별개로, OpenAI/Anthropic API는 콘솔에서 API 크레딧을 충전해야 동작해요. (무료 테스트는 **Google Gemini**가 가장 간편합니다.)
> - **절대 다른 사람에게 공유하지 마세요**: 발급받은 키는 TabBrief **설정(Settings)** 화면에만 붙여넣고, 채팅이나 GitHub에 올리지 마세요.

---

## ☁️ 백엔드 서버 실행하기 (Cloud 무료 3회 · 결제 · Notion 연동)

`server/` 폴더에 Hono + TypeScript 백엔드가 함께 들어 있어요. (`tabbrief` 폴더 안에서 실행)

```bash
cd server
npm install
```

그다음 환경 변수 설정 파일을 복사하고(`.env.example` → `.env`), LLM API 키·Lemon Squeezy·Notion OAuth 값을 채운 뒤 실행하세요:
- **Windows CMD**: `copy .env.example .env`
- **macOS / Linux / PowerShell**: `cp .env.example .env`

```bash
npm run dev
```

자세한 환경 변수·Lemon Squeezy·Notion OAuth·Cloud Run 배포 가이드는 [`server/README.md`](server/README.md)를 참고하세요.

---

## 📦 Chrome Web Store 등록 패키지 만들기

스토어 제출용 ZIP 파일과 심사 문서를 한 번에 준비할 수 있어요.

```bash
# 배포된 백엔드 HTTPS 주소를 주입해서 스토어용 ZIP 생성 (localhost 권한 자동 제거)
VITE_TABBRIEF_BACKEND_URL=https://api.yourdomain.com npm run package
```

실행하면 `release/tabbrief-v0.2.0.zip` 파일이 만들어지고, 아래 스토어 제출 문서가 `store/` 폴더에 준비되어 있어요:
- [`store/listing-ko.md`](store/listing-ko.md) / [`store/listing-en.md`](store/listing-en.md): 한국어·영어 스토어 소개글
- [`store/privacy-policy.md`](store/privacy-policy.md): 한/영 개인정보처리방침 (공개 URL 호스팅용)
- [`store/review-submission.md`](store/review-submission.md): 권한 사유서, 데이터 공개 체크리스트, 심사자 테스트 가이드

---

## 🔒 개인정보는 안전한가요?

- **API 키는 내 컴퓨터 안에만 저장돼요**: BYOK 모드에서 입력한 API 키는 크롬 로컬 저장소(`chrome.storage.local`)에만 보관되며, 외부 개발자 서버로 보내지 않아요.
- **꼭 필요할 때만 권한을 물어봐요**: 설치할 때 "모든 사이트 읽기" 권한을 무작정 요구하지 않고, 처음 비교 버튼을 눌렀을 때만 안전하게 요청해요.

---

## 🛠️ 개발자를 위한 폴더 안내 & 테스트 명령어

```text
tabbrief/
├── public/
│   ├── manifest.json          # 크롬 확장(MV3) 설정 파일
│   └── icons/                 # 확장 프로그램 아이콘 (16/32/48/128px)
├── src/
│   ├── background/index.ts    # 아이콘 클릭 시 사이드패널을 여는 백그라운드 워커
│   ├── content/domExtractor.ts# 웹페이지 본문·가격표·스펙 테이블 스마트 추출기
│   ├── core/
│   │   ├── llmProvider.ts     # OpenAI / Anthropic / Gemini BYOK + ManagedProxyProvider
│   │   ├── comparisonPipeline.ts # 1-Pass / Map-Reduce 자동 전환 비교 엔진
│   │   ├── exporters.ts       # Markdown / UTF-8 BOM CSV / 리치 HTML 내보내기
│   │   ├── notionClient.ts    # Notion OAuth 상태·페이지 조회·원클릭 내보내기 클라이언트
│   │   ├── textFragment.ts    # #:~:text= 원문 형광펜 링크 생성기
│   │   ├── chromeTabs.ts      # 탭 목록·권한·비활성 탭 fetch 폴백 오케스트레이터
│   │   ├── storage.ts         # 로컬 설정·히스토리·클라이언트 ID 저장소
│   │   ├── billing.ts         # Lemon Squeezy 백엔드 연동 + 로컬 폴백 BillingProvider
│   │   └── i18n.ts            # 한국어/영어 다국어 사전
│   └── sidepanel/             # React + Tailwind CSS 사이드패널 UI (Notion/업그레이드 모달 포함)
├── server/                    # Week 2 백엔드 (Hono 프록시 · Lemon Squeezy · Notion OAuth)
├── scripts/
│   └── package-extension.mjs  # Chrome Web Store 제출용 ZIP 패키징 및 manifest 검증 스크립트
├── store/                     # Chrome Web Store 소개글(한/영) · 개인정보처리방침 · 심사 가이드
└── tests/                     # Vitest 단위 테스트 (확장 16개 + 서버 13개)
```

```bash
# 확장 프로그램 검증 및 패키징
npm run typecheck   # TypeScript 타입 오류 검사
npm test            # 확장 단위 테스트 16개 실행
npm run build       # dist/ 프로덕션 번들 생성
npm run package     # release/tabbrief-v0.2.0.zip 생성

# 백엔드 서버 검증
cd server && npm run typecheck && npm test && npm run build
```
