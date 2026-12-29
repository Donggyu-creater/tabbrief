# Chrome Web Store 심사 제출용 — 권한 사유 & 데이터 사용 공개

개발자 대시보드 **개인정보 보호(Privacy practices)** 탭에 그대로 붙여 넣을 수 있는 영문 문구입니다.

## Single purpose (단일 목적)
> TabBrief compresses the browser tabs a user selects into a single structured comparison table and decision brief, with source links and export options.

## Permission justifications

| Permission | Justification (paste into dashboard) |
| --- | --- |
| `tabs` | Lists the titles, URLs, and favicons of tabs in the current window so the user can choose which tabs to compare, and focuses/opens a source tab when the user clicks a citation link. |
| `tabGroups` | Shows the user's Chrome tab groups so an entire research group can be selected for comparison in one click. |
| `scripting` | Injects a read-only text extractor into the tabs the user explicitly selected, only when the user clicks "Generate", to read headings, tables, and main text for the comparison. |
| `sidePanel` | The entire user interface is displayed in Chrome's side panel so users can compare without leaving their current page. |
| `storage` | Saves settings, the user's own API key (BYOK), and brief history locally on the device. |
| Host permission: `api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com` | Sends the selected tab text to the AI provider the user chose with their own API key (BYOK). |
| Host permission: TabBrief backend (e.g. `https://api.tabbrief.app/*`) | Free/Pro managed AI proxy, license activation, and Notion export. |
| Optional host permission: `https://*/*`, `http://*/*` | Requested at runtime on the first comparison (not at install) so the extension can read text from whichever pages the user selects. Comparison targets are arbitrary websites, so a narrower pattern is not possible. |

## Remote code
> No. All JavaScript is bundled in the extension package. The extension only makes API (data) requests; it does not load or execute remote code.

## Data usage disclosures (check these boxes)
- ✅ **Website content** — text of user-selected tabs, sent to the AI provider to generate the brief.
- ✅ **Authentication information** — the user's own AI API key (stored locally) and Notion OAuth token (server, for user-requested export).
- ✅ **Personally identifiable information** — customer email from purchases (Lemon Squeezy), for license management only.
- ❌ Health, financial/payment card data (handled entirely by Lemon Squeezy), location, web history, user activity, personal communications.

## Certifications (all must be checked)
- I do not sell or transfer user data to third parties, outside of the approved use cases.
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose.
- I do not use or transfer user data to determine creditworthiness or for lending purposes.

## Reviewer test notes (Test instructions field)
> 1. Open 2–3 product or pricing pages (e.g. notion.so/pricing, linear.app/pricing).
> 2. Click the TabBrief toolbar icon to open the side panel.
> 3. Settings → choose "TabBrief Cloud" (no key required, 3 free/day) and Save.
> 4. Compare tab → select the tabs → "Generate". Grant the one-time site access prompt.
> 5. Click ↗ in any cell to open the source with the quote highlighted.
