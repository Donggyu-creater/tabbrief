# TabBrief Privacy Policy / 개인정보처리방침

_Last updated / 최종 수정일: 2026-12-28_

> 이 문서를 공개 URL(예: GitHub Pages, Notion 공개 페이지)에 게시한 뒤 Chrome Web Store 개발자 대시보드의 **개인정보처리방침 URL**에 입력하세요. `[연락처 이메일]` 부분은 실제 주소로 바꿔 주세요.

---

## English

TabBrief ("we", "the extension") is a Chrome extension that compresses selected browser tabs into a comparison table and decision brief.

### 1. Data we process
| Data | When | Where it goes | Stored by us? |
| --- | --- | --- | --- |
| Text content of tabs **you select** (title, URL, headings, tables, main text) | Only when you click "Generate" | Your chosen AI provider (OpenAI, Anthropic, Google Gemini) directly, **or** the TabBrief Cloud proxy, which forwards it to an AI provider | **No.** The proxy does not log or store page content or generated briefs. |
| BYOK API keys | When you enter them in Settings | Stored only in `chrome.storage.local` on your device; sent only to the provider you selected | No |
| Generated briefs & history | After generation | Stored only in `chrome.storage.local` on your device | No |
| Anonymous client ID (random string, e.g. `tb_…`) | First use of Cloud / billing / Notion | TabBrief Cloud server | Yes — to count daily free usage and link purchases/Notion connection |
| Daily usage count | Each Cloud generation | TabBrief Cloud server | Yes (count only, per day) |
| Purchase info (plan, license key, customer email) | When you buy via Lemon Squeezy or activate a license | Lemon Squeezy (Merchant of Record) and TabBrief Cloud | Yes — to provide Pro features |
| Notion OAuth access token & workspace name | When you connect Notion | TabBrief Cloud server | Yes — only to create pages you request; deleted when you disconnect |

We do **not** collect browsing history, read tabs you did not select, use data for advertising, or sell data to anyone.

### 2. Permissions
- `tabs`, `tabGroups`: list titles/URLs of tabs in the current window so you can choose which to compare.
- `scripting` + optional host access (`https://*/*`, `http://*/*`): read text from the tabs **you select**, only after you grant access on first use.
- `sidePanel`: show the TabBrief UI in Chrome's side panel.
- `storage`: save settings, API keys, and history locally.

### 3. Third parties
- **AI providers** (OpenAI, Anthropic, Google) — process selected tab text under their own privacy policies.
- **Lemon Squeezy** — payment processing and tax handling.
- **Notion** — only if you connect it, to create pages in your workspace.

### 4. Retention & deletion
- Local data: uninstall the extension or clear history in the History tab.
- Notion token: click "Disconnect" in TabBrief, or revoke access in Notion settings.
- Server-side usage counts, client ID, and entitlements: email us to request deletion.

### 5. Chrome Web Store Limited Use
TabBrief's use of information received from Chrome APIs adheres to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Data is used only to provide the user-facing comparison feature.

### 6. Contact
[연락처 이메일 / contact email]

---

## 한국어

TabBrief(이하 "확장 프로그램")는 사용자가 선택한 브라우저 탭을 비교표와 의사결정 브리프로 정리해 주는 크롬 확장 프로그램입니다.

### 1. 처리하는 정보
| 정보 | 수집 시점 | 전송 대상 | 서버 저장 여부 |
| --- | --- | --- | --- |
| **사용자가 선택한** 탭의 텍스트(제목, URL, 제목 태그, 표, 본문) | "비교표 생성" 클릭 시에만 | 사용자가 고른 AI 제공자(OpenAI, Anthropic, Google Gemini)에 직접 전송, **또는** TabBrief Cloud 프록시를 거쳐 AI 제공자로 전달 | **저장하지 않음.** 프록시는 페이지 내용과 생성 결과를 기록·보관하지 않습니다. |
| BYOK API 키 | 설정에서 입력 시 | 기기의 `chrome.storage.local`에만 저장, 선택한 AI 제공자에게만 전송 | 저장하지 않음 |
| 생성된 브리프·히스토리 | 생성 후 | 기기의 `chrome.storage.local`에만 저장 | 저장하지 않음 |
| 익명 클라이언트 ID(무작위 문자열, 예: `tb_…`) | Cloud·결제·Notion 최초 사용 시 | TabBrief Cloud 서버 | 저장 — 일일 무료 사용량 계산 및 구매/Notion 연결 식별용 |
| 일일 사용 횟수 | Cloud로 생성할 때마다 | TabBrief Cloud 서버 | 저장 (날짜별 횟수만) |
| 구매 정보(플랜, 라이선스 키, 결제 이메일) | Lemon Squeezy 결제 또는 라이선스 활성화 시 | Lemon Squeezy(판매 대행자) 및 TabBrief Cloud | 저장 — Pro 기능 제공용 |
| Notion OAuth 토큰 및 워크스페이스 이름 | Notion 연결 시 | TabBrief Cloud 서버 | 저장 — 사용자가 요청한 페이지 생성에만 사용, 연결 해제 시 삭제 |

TabBrief는 방문 기록을 수집하지 않으며, 선택하지 않은 탭은 읽지 않고, 광고 목적으로 사용하거나 제3자에게 판매하지 않습니다.

### 2. 권한 사용 목적
- `tabs`, `tabGroups`: 비교할 탭을 고를 수 있도록 현재 창의 탭 제목·URL 목록 표시
- `scripting` + 선택적 사이트 접근(`https://*/*`, `http://*/*`): **사용자가 선택한** 탭의 텍스트 읽기 (첫 실행 시 사용자가 허용한 경우에만)
- `sidePanel`: 크롬 사이드패널에 화면 표시
- `storage`: 설정·API 키·히스토리를 기기에 저장

### 3. 제3자
- **AI 제공자**(OpenAI, Anthropic, Google): 선택한 탭 텍스트를 각사의 개인정보처리방침에 따라 처리
- **Lemon Squeezy**: 결제 및 세금 처리
- **Notion**: 연결한 경우에만, 사용자의 워크스페이스에 페이지 생성

### 4. 보관 및 삭제
- 기기 내 데이터: 확장 프로그램 삭제 또는 히스토리 탭에서 삭제
- Notion 토큰: TabBrief에서 "연결 해제" 또는 Notion 설정에서 접근 권한 취소
- 서버의 사용량·클라이언트 ID·구매 정보: 아래 이메일로 삭제 요청

### 5. 문의
[연락처 이메일 / contact email]
