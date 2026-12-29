# TabBrief 런칭 홍보 키트 (GeekNews · Product Hunt · 20초 데모 스크립트)

---

## 1. GeekNews (Show GN — 한국어)

### 추천 제목 (택 1)
- **Show GN: 열어둔 리서치 탭 20개를 1장의 비교표·의사결정 브리프로 압축하는 크롬 확장 — TabBrief**
- **Show GN: TabBrief — 여러 탭을 한 번에 교차 비교해 출처 형광펜 링크 포함 비교표로 만드는 오픈소스 크롬 확장**

### 본문 초안
경쟁사 조사, SaaS 툴 비교, 쇼핑을 할 때마다 크롬 탭을 15~20개씩 열어두고 결국 엑셀이나 노션에 가격·장단점을 수작업으로 옮겨 적는 일이 반복되어 직접 만들었습니다.

기존 브라우저 AI 사이드바들은 대부분 **'지금 보고 있는 1개 탭 요약'**에 그치는데, **TabBrief**는 **'열어둔 여러 탭을 한꺼번에 교차 비교해 1장의 의사결정 표로 만드는 워크플로우'**에만 집중했습니다.

**핵심 기능**
- **멀티탭 원클릭 교차 비교**: 현재 창의 원하는 탭(또는 크롬 탭 그룹)을 골라 프리셋(자동 / SaaS·툴 / 쇼핑 / 기술 문서)과 추가 질문으로 비교표·TL;DR·상황별 추천을 생성
- **원문 형광펜 점프 (`↗`)**: 표의 모든 셀 옆 `↗` 버튼을 누르면 Chrome Text Fragment(`#:~:text=`)로 원래 웹페이지의 근거 문장에 형광펜이 칠해진 위치로 바로 이동 (AI 환각 검증용)
- **적응형 1-Pass / Map-Reduce 파이프라인**: 12탭 이하는 단일 호출로 빠르게, 13탭 이상은 Map-Reduce로 자동 전환해 정보 손실 방지
- **원클릭 내보내기**: Markdown, 리치 표(구글 문서·시트 서식 유지 붙여넣기), UTF-8 BOM CSV(엑셀 한글 깨짐 방지), Notion 연동
- **BYOK(본인 API 키) 우선 & 로컬 저장**: OpenAI / Google Gemini / Anthropic 키를 `chrome.storage.local`에만 보관해 중간 서버 없이 직접 호출 가능 (권한도 첫 비교 실행 시에만 `optional_host_permissions`로 요청)

**기술 스택**
- Chrome Extension MV3 (Side Panel), React 19, TypeScript, Tailwind CSS v4, Vite
- Backend: Hono + TypeScript on Google Cloud Run + Firestore Enterprise

**링크**
- Chrome Web Store: `[심사 통과 후 링크 입력]`
- GitHub (오픈소스): https://github.com/Donggyu-creater/tabbrief

직접 써보시고 불편한 점이나 추가되었으면 하는 비교 프리셋이 있다면 피드백 부탁드립니다!

---

## 2. Product Hunt (English)

### Name
**TabBrief**

### Tagline (60 chars max)
`Turn 20 open research tabs into 1 comparison table` *(50 chars)*

### Short Description
Stop juggling 20+ tabs when comparing tools, products, or docs. TabBrief reads your selected Chrome tabs in one click and generates a structured comparison matrix + TL;DR decision brief, complete with source highlight links (`#:~:text=`) to verify every cell — plus 1-click Markdown, Rich Table, CSV, and Notion export.

### Topics
- Productivity
- Chrome Extensions
- Artificial Intelligence
- Research

### Maker's First Comment
Hey Product Hunt! 👋

Whenever I researched SaaS tools, cloud pricing, or products to buy, I always ended up with 20+ open Chrome tabs — and still had to copy-paste prices and features into a spreadsheet to make a decision.

Built-in browser AI sidebars are great for summarizing **one** page, but they don't solve **cross-tab comparison**.

So I built **TabBrief** — a Chrome Side Panel extension that turns dozens of selected tabs into one clean comparison matrix and decision brief:
- **1-Click Multi-Tab Matrix**: Pick tabs (or Chrome Tab Groups), choose a preset (Auto, SaaS, Shopping, Tech Docs), and add custom criteria like *"Annual pricing for a 5-person team"*.
- **Verify Every Fact (`↗`)**: Every cell includes a Chrome Text Fragment (`#:~:text=`) link that jumps straight to the exact highlighted quote on the source page.
- **Handles 20+ Tabs**: Automatically switches from fast 1-Pass to Map-Reduce synthesis when you compare 13+ tabs.
- **Export Anywhere**: Copy as Markdown, paste as a Rich HTML Table into Google Docs/Sheets, download Excel-ready CSV, or sync to Notion.
- **Private BYOK Mode**: Plug in your own OpenAI, Google Gemini, or Anthropic key — keys stay strictly in `chrome.storage.local` with zero middleman servers.

I'd love your feedback! What comparison workflow (e.g., job hunting, academic papers, real estate) would you use TabBrief for?

---

## 3. 20초 데모 GIF / 영상 촬영 스크립트 (Product Hunt · X · Reddit용)

> **권장 촬영 환경**: 1280×800 크롬 창, 비교용 실제 사이트 6~8개 미리 열어두기 (예: Notion, Linear, Asana, ClickUp, Monday, Jira 가격 페이지), Screen Studio / OBS / Kap 등으로 20초 녹화.

| 구간 | 화면 액션 | 자막 / 핵심 메시지 |
| --- | --- | --- |
| **0–4초** (문제) | 탭이 15개 이상 열려 있는 크롬 상단 탭 바를 빠르게 훑기 → 오른쪽 위 **TabBrief 아이콘** 클릭 | `20+ open tabs for research?` |
| **4–10초** (생성) | 사이드패널에서 탭 선택 → 프리셋 `SaaS · Tools` 클릭 → **Generate Brief** 클릭 → 진행 바 → 완성된 비교표 & TL;DR 등장 | `1 click → Structured Comparison Matrix + TL;DR` |
| **10–15초** (차별점) | 비교표의 가격 셀 옆 **`↗` 버튼** 클릭 → 원래 가격 페이지가 열리며 **정확한 가격 문장에 노란 형광펜**이 칠해지는 장면 | `Verify every number with 1-click source highlights` |
| **15–20초** (내보내기) | **Markdown / CSV / Rich Table** 복사 클릭 → Google Docs 또는 Notion에 깔끔한 표가 붙여넣기 되는 장면 + 로고 엔드카드 | `Export to Notion, Sheets & Markdown — Free BYOK` |

### X (Twitter) / Reddit 짧은 포스트 템플릿
> I got tired of having 20+ open tabs every time I compared SaaS tools or products, so I built **TabBrief** — a Chrome extension that compresses selected tabs into 1 comparison table + decision brief.
>
> Best part: every cell has a `↗` link that jumps directly to the highlighted source quote on the original page.
>
> Works with your own Gemini/OpenAI/Claude key (stored locally).
> Try it here: `[Chrome Web Store URL]`
> Open source: https://github.com/Donggyu-creater/tabbrief
