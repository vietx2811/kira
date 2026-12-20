# KIRA onboarding wizard — đặc tả

Status: đặc tả, chưa code. Viết theo brief Orchestrator ("app cần có onboarding giúp người dùng
setup mọi thứ từ extension cho đến AI connect một cách thuận lợi"), để Worker/UI-UX triển khai sau.
Mockup kèm theo ở `docs/design/onboarding/` (xem §7).

## 1. Hiện trạng và vấn đề

`OnboardingOverlay` (`apps/desktop/src/main.tsx:9579`) là một thẻ tình trạng 2 dòng (AI, lấy ảnh
từ trình duyệt). Mỗi dòng có một nút: "Kết nối"/"Cài đặt". Cả hai nút đều gọi
`onClose()` ngay lập tức cùng lúc với hành động của nó (`main.tsx:9020-9027`):

```tsx
onConnectAi={openAiProviderSettings}   // nút gọi (onConnectAi(); onClose())
onOpenCapture={openCaptureSettings}    // nút gọi (onOpenCapture(); onClose())
```

Bấm một trong hai nút đóng thẻ onboarding luôn và thả người dùng vào Settings, không có đường
quay lại thẻ, không có xác nhận "đã xong bước này chưa". Cờ hoàn tất là
`kira.onboarding.v1.completed` trong `localStorage` (`main.tsx:2219`, đọc/ghi ở
`main.tsx:20507-20515`), kiểu boolean toàn cục, không có khái niệm "đang ở bước nào" hay "bước
nào đã bỏ qua".

Lối vào lại đã có sẵn: Settings > Advanced có nút "Đặt lại onboarding"
(`settings.advanced.resetOnboarding`, `SettingsAdvancedTab.tsx:111`) gọi `resetOnboarding()`
(`main.tsx:6005-6010`), xoá cờ và mở lại overlay. Giữ nguyên lối vào này, chỉ đổi đích nó mở ra
(wizard mới thay vì thẻ cũ).

## 2. Nguyên tắc (từ brief, không thương lượng)

1. **Từng bước bỏ qua được.** Không bước nào ép phải hoàn tất mới sang bước kế.
2. **Kiểm trạng thái thật tại chỗ**, không đá người dùng sang Settings rồi bỏ mặc. Mỗi bước tự
   gọi đúng lệnh/状态 mà Settings dùng (không nhân bản logic, xem §4).
3. **Thanh tiến độ** hiển thị xuyên suốt 5 bước.
4. **Mở lại được từ Settings** (đã có lối vào, xem §1) và **tiếp tục đúng chỗ đang dở**, không
   phải làm lại từ đầu.
5. **Lưu tiến độ từng bước**, không chỉ một cờ hoàn tất/chưa hoàn tất.

## 3. Kiến trúc luồng

### 3.1 Vì sao hầu hết trạng thái không cần lưu

Bốn trong năm bước có trạng thái "đã xong" suy ra được trực tiếp từ dữ liệu thật đang có trong
app (persona file, danh sách AI provider, trạng thái cài extension, cờ MCP, project đang mở) —
y hệt cách Settings hiển thị chúng hôm nay. Lưu lại một bản sao "đã xong" riêng cho wizard chỉ tạo
thêm một nguồn sự thật có thể lệch khỏi thực tế (persona có thể bị xoá sau, AI có thể bị ngắt kết
nối sau). **Chỉ lưu thứ không suy ra được: người dùng đã bỏ qua bước nào, và đang ở bước nào.**

### 3.2 Schema lưu trữ

Khoá mới `kira.onboarding.v2.state` (localStorage), thay cho `kira.onboarding.v1.completed`:

```typescript
type OnboardingStateV2 = {
  version: 2
  completed: boolean          // đã bấm "Xong" ở cuối, hoặc đã tắt hẳn wizard
  currentStep: OnboardingStepId | null   // bước đang dở, null nếu completed
  skippedSteps: OnboardingStepId[]       // bước đã bấm "Bỏ qua"
}

type OnboardingStepId = 'persona' | 'ai' | 'extension' | 'mcp' | 'board'
```

**Di trú từ v1:** nếu `kira.onboarding.v1.completed === 'true'` và chưa có `v2.state`, ghi thẳng
`{ version: 2, completed: true, currentStep: null, skippedSteps: [] }` và không mở wizard — người
dùng đã onboard xong theo luồng cũ không bị bắt làm lại. Xoá key v1 sau khi di trú (một lần).

### 3.3 Mở, tiếp tục, đóng

- **Lần đầu mở app** (chưa có state nào, hoặc `completed === false`): tự mở wizard tại
  `currentStep` đã lưu (hoặc bước 1 nếu `currentStep` null).
- **Settings > Advanced > "Khởi động lại onboarding"** (đổi tên khỏi "Đặt lại onboarding", xem
  §6): ghi `{ version: 2, completed: false, currentStep: 'persona', skippedSteps: [] }`, mở
  wizard tại bước 1. Khác hành vi cũ: không ép mở Settings dialog phía sau đồng thời — chỉ mở
  wizard (xem gotcha về mở hai lớp overlay lúc 3.4).
- **Đóng wizard giữa chừng** (phím Esc, hoặc nút "Đóng", nếu có — xem câu hỏi mở §8): lưu
  `currentStep` hiện tại, `completed` giữ `false`. Lần sau mở lại đúng bước đó.
- **Hoàn tất bước 5** (hoặc bấm "Xong" ở màn hình cuối): `completed: true`, `currentStep: null`.

### 3.4 Container: đổi từ backdrop tự viết sang kit Modal

`OnboardingOverlay` hiện là `<div className="onboarding-backdrop">` tự viết CSS (không phải kit
`ModalOverlay`/`Modal`, `components/application/modals/modal.tsx`), nên không có khái niệm nhiều
bước, không có stack quản lý khi mở cùng lúc với Settings. Đề xuất: wizard mới dùng kit
`ModalOverlay`/`Modal`/`Dialog` (giống Settings dialog), giữ `kira-aura` + icon app ở header làm
điểm nhận diện Ink & Paper còn lại (không mất bản sắc khi chuyển sang kit, giống cách Settings đã
làm). Dùng kit Modal thì "mở lại từ Settings trong khi Settings đang mở" không còn là hai overlay
chồng nhau kiểu custom nữa, mà là swap nội dung trong cùng cơ chế `ModalOverlay` React Aria đang
lo (focus trap, Esc, backdrop) — đỡ phải tự quản lý z-index hai lớp như code cũ.

### 3.5 Thanh tiến độ

5 đoạn (segment), không phải chấm tròn: mỗi đoạn = một bước, tô đầy khi đã qua hoặc đã bỏ qua,
viền khi đang ở đó, mờ khi chưa tới. Nhãn bước hiện dưới dạng tooltip khi hover từng đoạn (không
cần 5 label chữ chạy ngang, chật ở khung hẹp). Bấm vào một đoạn đã qua quay lại đúng bước đó (điều
hướng tự do về sau, không chỉ "Tiếp"/"Quay lại" tuyến tính) — khớp "mỗi bước bỏ qua được" nghĩa là
thứ tự không bắt buộc cứng.

Kit **chưa có** component progress-steps đã vendor trong repo (`components/base/` hiện chỉ có
avatar/badges/button-group/buttons/checkbox/dropdown/input/radio-buttons/select/slider/tags/
textarea/toggle/tooltip — không có progress hay step). Việc cần làm trước khi code: vendor
`progress-steps` từ Untitled UI React (dạng "simple" không cần icon/description phức tạp), hoặc
nếu kéo nguyên component nặng hơn cần thiết thì tự ráp thanh tiến độ bằng `<div>` + token màu theo
style kit (`bg-brand-solid` cho đoạn đã qua, `ring-primary` cho đoạn hiện tại), vì đây chỉ là 5
đoạn ngang, không cần animation phức tạp.

## 4. Năm bước

### 4.1 Bước 1 — Về bạn (persona)

**Mục tiêu:** điền `~/.creative-os/user.json` để mọi prompt Kira gửi đi có context đúng người.

**Tái dùng y nguyên, không viết lại:** `<PersonaSection lang={lang} />`
(`components/application/settings/PersonaSection.tsx`) đã tự quản lý load/save/preview, không
nhận prop nào ngoài `lang`. Brief nói "dùng lại form ở Settings > General" — đây đúng nghĩa đen,
không phải "làm form tương tự".

**Trạng thái thật:** persona đã có tên hay chưa (`persona.name` non-empty sau
`normalizePersona(readPersonaFile())`). Không có trạng thái lỗi riêng: lỗi đọc file đã có
`status === 'error'` nội bộ của `PersonaSection`, hiển thị `error` ngay trong form, không cần
wizard bọc thêm lớp lỗi nào khác.

**UI wizard quanh nó:** chỉ thêm khung "Tiếp" / "Bỏ qua" bên dưới form, không có khái niệm
"đang kiểm" (persona không async-check gì ngoài đọc file một lần khi mount, đã có `status:
'loading'` sẵn trong component).

**Copy mới cần (ngoài copy đã có trong `PersonaSection`):**

| key | en | vi |
|---|---|---|
| `onboarding.step.persona.title` | About you | Về bạn |
| `onboarding.step.persona.hint` | Kira uses this on every request so you never repeat yourself. You can fill this in later from Settings. | Kira dùng cái này cho mọi yêu cầu, để bạn không phải lặp lại. Bạn có thể điền sau trong Settings. |

**Component kit:** không component mới, chỉ bọc `PersonaSection` trong khung bước của wizard.

### 4.2 Bước 2 — Kết nối AI

**Mục tiêu:** chọn một trong ba đường: Codex (ChatGPT OAuth/device-code), Claude Code (CLI,
Terminal), hoặc API key (OpenAI/Anthropic/một provider OpenAI-compatible khác).

**Trạng thái thật và cách kiểm, theo từng đường:**

- **Codex:** `requestCodexLogin(method, apiKey?)` → lệnh Tauri `codex_login`
  (`kira/ai/aiProviderDomain.ts:349-351`), tiến trình realtime qua sự kiện `codex://login`
  (`onCodexLoginProgress`, dòng 367-369) — payload là `{type: 'oauth_url'|'device_code'|
  'success'|'error', ...}`. Bước này **có** trạng thái "đang kiểm" thật (chờ OAuth callback hoặc
  device code xác nhận), khác hẳn Claude Code bên dưới.
- **Claude Code:** `openClaudeCodeLoginTerminal()` → lệnh `claude_code_open_login_terminal`
  (dòng 363-365). **Không có** sự kiện tiến trình — đây là ràng buộc đã chốt trong `CLAUDE.md`
  ("KIRA không render login UI, không đọc hay lưu token"): mở Terminal rồi thôi. Nút "Kiểm tra
  lại" ở đây gọi thẳng `test_ai_provider` (xem dưới) sau khi người dùng tự báo đã đăng nhập xong
  trong Terminal — không có cách nào app tự biết Terminal đã đăng nhập thành công, phải dựa vào
  test chủ động.
- **API key:** nhập key, bấm "Kết nối" → `connectAiProvider(providerId, secret)`
  (`main.tsx:6140-...`), đã gộp sẵn lưu key (`saveNativeProviderSecret`, Keychain) + test
  (`testNativeAiProvider`) + fetch model list thành một bước, không cần wizard tự ráp 3 lệnh
  riêng. Link lấy key theo provider: `aiProviderKeyHelp(type, t)` (dòng 176-188) đã có sẵn URL
  OpenAI/Anthropic.
- **Nút "Kiểm tra lại"** (mọi đường, sau khi đã có provider): `testAiProvider(providerId)`
  (`main.tsx:6112-6134`) → lệnh `test_ai_provider`, trả `{status, connected, message}`.

**Trạng thái UI (3 trạng thái theo yêu cầu brief):**

| Trạng thái | Khi nào | Hiển thị |
|---|---|---|
| Đang kiểm | Codex: chờ `oauth_url`/`device_code` → `success`; API key: trong lúc `connectAiProvider` chạy | Spinner trên nút, nhãn "Đang kiểm tra kết nối…" |
| OK | `result.connected === true` | Badge xanh + tên provider + nút "Tiếp" sáng lên |
| Lỗi, kèm cách sửa | `result.connected === false`, hoặc `codex://login` trả `{type:'error'}` | Badge đỏ + `result.message` (đã là câu người đọc được, xem `testNativeAiProvider`) + nút "Kiểm tra lại"; với Claude Code cụ thể, câu lỗi gợi ý mở Terminal lại nếu message khớp chưa đăng nhập |

**Copy mới:**

| key | en | vi |
|---|---|---|
| `onboarding.step.ai.title` | Connect AI | Kết nối AI |
| `onboarding.step.ai.hint` | Pick one. You can add more or switch later in Settings. | Chọn một đường. Bạn có thể thêm hoặc đổi sau trong Settings. |
| `onboarding.step.ai.option.codex` | Codex | Codex |
| `onboarding.step.ai.option.claudeCode` | Claude Code | Claude Code |
| `onboarding.step.ai.option.apiKey` | API key | API key |
| `onboarding.step.ai.claudeCode.hint` | Opens Terminal to run `claude auth login`. KIRA never sees your token. | Mở Terminal để chạy `claude auth login`. KIRA không bao giờ thấy token của bạn. |
| `onboarding.step.ai.checking` | Checking connection… | Đang kiểm tra kết nối… |
| `onboarding.step.ai.retry` | Check again | Kiểm tra lại |

**Component kit:** `ButtonGroup`/`ButtonGroupItem` (chọn 1 trong 3 đường, mẫu đã dùng ở
`SettingsGeneralTab.tsx:84-97` cho chọn ngôn ngữ), `Input` (API key), `Badge` (trạng thái kết nối),
`Button` với `isLoading` (đang kiểm).

### 4.3 Bước 3 — Extension

**Mục tiêu:** cài, bật Chrome và/hoặc Safari, xác nhận extension thực sự nói chuyện được với app.

**Trạng thái thật, tái dùng nguyên lệnh Settings đã dùng
(`SettingsCaptureTab.tsx`):**

- `get_extension_install_status` → lệnh Tauri cùng tên, trả `ExtensionInstallStatus { chrome,
  safari: ExtensionTargetStatus }`, mỗi target có `{installed, disabled, available, detail,
  installPath}` (`kira/ai/aiProviderDomain.ts:79-89`). **Đây là kiểm trên đĩa** (file extension có
  nằm đúng chỗ, có bật trong `Preferences`/registry hay không) — **không phải** bằng chứng
  extension đang chạy và nói chuyện được với app.
- Nút làm mới: `refreshExtensionInstallStatus()` → gọi lại lệnh trên.
- Cài: `onExtensionAction(target.installActionId)`, mở trang cài/trang extension của trình
  duyệt; copy đường dẫn: `onCopyChromeDistPath()`.

**Khoảng trống với đúng điều brief yêu cầu ("xác nhận extension đã nói chuyện được với app qua
cổng 47653, last seen"):** hiện **không có** tín hiệu sống chung cho mọi extension. Tín hiệu
"last seen" duy nhất đang có là của riêng Pinterest (`kira:connection` event, chỉ gửi khi
`service: 'pinterest'`, xem §5) — không phải bằng chứng "extension đang chạy", chỉ là bằng chứng
"extension vừa kiểm tra login Pinterest". Việc cần thêm backend nằm ở §5.

**Trạng thái UI (3 trạng thái):**

| Trạng thái | Khi nào | Hiển thị |
|---|---|---|
| Đang kiểm | Đang gọi `refreshExtensionInstallStatus` | Spinner trên nút làm mới |
| OK | `installed && !disabled` **và** có bằng chứng sống (xem §5; tạm thời cho tới khi có handshake: chỉ `installed && !disabled`, ghi rõ trong UI là "đã cài" chứ không khẳng định "đang chạy") | Badge xanh "Đã cài" + (khi có handshake) "Thấy lần cuối {thời gian}" |
| Lỗi, kèm cách sửa | Chưa cài, hoặc cài rồi mà bị tắt (`disabled`) | `status.detail` (đã là câu người đọc được từ Rust) + nút cài / nút mở trang extension để bật lại |

Pinterest xuất hiện trong bước này như một mục phụ, không phải mục bắt buộc: dùng nguyên
`pinterestConnectionStatus`/`onOpenPinterestLogin` đã có, badge + "Thấy lần cuối" y hệt
`SettingsCaptureTab.tsx:54-77`.

**Copy mới:**

| key | en | vi |
|---|---|---|
| `onboarding.step.extension.title` | Browser extension | Extension trình duyệt |
| `onboarding.step.extension.hint` | Install it to pull images from Chrome or Safari straight onto your board. | Cài để kéo ảnh từ Chrome hoặc Safari thẳng vào board. |
| `onboarding.step.extension.live.unknown` | Installed. Open a tab and use it once to confirm it is talking to KIRA. | Đã cài. Mở một tab và dùng thử một lần để xác nhận nó nói chuyện được với KIRA. |

**Component kit:** tái dùng gần nguyên khối JSX của `SettingsCaptureTab.tsx` (Badge, Button,
Tooltip, `<details>` cho các bước cài Chrome) — đề xuất tách phần render một target extension
thành component dùng chung giữa Settings và wizard thay vì copy JSX (xem §6 việc cần làm).

### 4.4 Bước 4 — MCP (tuỳ chọn)

**Mục tiêu:** bật MCP server cho Claude Desktop hoặc Claude Code CLI, sao chép config dán vào
client.

**Tái dùng y nguyên:** `<SettingsMcpSection status={...} onToggle={...} onCopyClientConfig={...}
t={t} />` (`components/application/settings/SettingsMcpSection.tsx`) đã có đủ: toggle bật/tắt,
hiển thị port + token khi bật, hai nút sao chép config (`claude_desktop`/`claude_code_cli`), tự xử
lý trạng thái "đã sao chép" tạm thời. Không viết UI mới, chỉ bọc trong khung bước.

**Trạng thái thật:** `McpServerInfo { enabled, port, token }` (`kira/mcpServer.ts:15-19`), đọc qua
store `useMcpServerStore`.

**Vì sao bước này không có trạng thái "lỗi kèm cách sửa" theo đúng nghĩa 3 trạng thái:** bật/tắt
không tự thất bại trừ khi port đã bị chiếm — trường hợp đó `SettingsMcpSection` đã tự hiển thị lỗi
native qua `error` state nội bộ của nó (đã sửa ở commit `264ebb2`: hiển thị đúng chuỗi lỗi native
thay vì câu chung chung). Wizard không cần bọc thêm lớp lỗi.

**Đây là bước duy nhất mặc định có thể không áp dụng cho nhiều người dùng** (không dùng Claude
Desktop/Code làm client MCP) — nút "Bỏ qua" ở đây nên là lựa chọn mặc định về mặt cảm giác (không
tô đậm như "Tiếp"), không phải vì kỹ thuật khác bước khác, mà vì brief gọi thẳng bước này là "tuỳ
chọn".

**Copy mới:**

| key | en | vi |
|---|---|---|
| `onboarding.step.mcp.title` | MCP (optional) | MCP (tuỳ chọn) |
| `onboarding.step.mcp.hint` | Lets Claude Desktop or Claude Code read and propose ideas on your board. Skip if you do not use either. | Cho Claude Desktop hoặc Claude Code đọc và đề xuất ý tưởng lên board của bạn. Bỏ qua nếu không dùng cái nào. |

**Component kit:** không mới, nguyên `SettingsMcpSection`.

### 4.5 Bước 5 — Board đầu tiên

**Mục tiêu:** rời onboarding với một board có sẵn thứ gì đó, không phải canvas trắng.

**Hai đường, tái dùng nguyên hàm đã có:**

- **Welcome project:** `openWelcomeProject(true)` (`main.tsx:4273-4280`) — áp template `'welcome'`,
  chuyển sang Canvas, và (tham số `true`) tự đánh dấu hoàn tất onboarding. Đường này không cần AI,
  luôn sẵn sàng.
- **Dựng nháp bằng AI:** `draftBoardFromPrompt(prompt)` (`main.tsx:4301-...`) — cùng hàm "zero
  state" đã dùng cho canvas trắng, sinh node từ một câu mô tả, giữ lịch sử để Cmd+Z lùi lại được.
  **Phụ thuộc bước 2:** `textModelProvider()` phải trả về non-null, tức phải có ít nhất một AI
  provider sẵn sàng. Nếu bước 2 bị bỏ qua hoặc chưa kết nối xong, lựa chọn này disable kèm chú
  thích trỏ ngược lại bước 2 (không ẩn hẳn, để người dùng hiểu vì sao nó mờ — tránh cảm giác thiếu
  tính năng).

**Trạng thái UI:** "Đang kiểm" ở đây là lúc `draftBoardFromPrompt` đang gọi AI (đã có nhãn
`ai.status.drafting` sẵn trong UI_STRINGS); lỗi là khi hàm trả về string lỗi
(`t('zero.error.noAi', lang)` khi không có provider, hoặc lỗi parse/generate khác) — hiển thị ngay
dưới ô nhập prompt, kèm nút quay lại bước 2 nếu lỗi là "chưa có AI".

**Copy mới:**

| key | en | vi |
|---|---|---|
| `onboarding.step.board.title` | Your first board | Board đầu tiên |
| `onboarding.step.board.welcome` | Start from the welcome board | Bắt đầu từ board chào mừng |
| `onboarding.step.board.aiPrompt` | Or describe what you want and let AI draft it | Hoặc mô tả thứ bạn muốn và để AI dựng nháp |
| `onboarding.step.board.aiDisabledHint` | Connect an AI provider in step 2 first | Kết nối AI ở bước 2 trước đã |
| `onboarding.step.board.finish` | Done | Xong |

**Component kit:** `Button` (hai lựa chọn), `TextArea` hoặc `Input` (prompt AI, mẫu theo ô nhập
prompt "zero state" đã có).

## 5. Backend: đã có và cần thêm

### 5.1 Đã có (grep `lib.rs`, không cần đụng)

| Lệnh | Dùng ở bước |
|---|---|
| `test_ai_provider` | 2 |
| `codex_login` / `codex_cancel_login` / `codex_logout`, sự kiện `codex://login` | 2 |
| `claude_code_open_login_terminal` | 2 |
| `get_extension_install_status` / `open_extension_install_target` / `sync_chrome_extension_dist_command` | 3 |
| `kira:connection` event (chỉ `service: "pinterest"`, `lib.rs:4877-4889`, `validate_connection_payload` `lib.rs:5041`) | 3 (mục phụ Pinterest) |
| MCP server start/stop/copy-config (đứng sau `SettingsMcpSection`, đã merge trong task MCP Settings trước) | 4 |
| Lưu/đọc `~/.creative-os/user.json` (qua `personaStore.ts`) | 1 |

### 5.2 Cần thêm

**"Extension handshake" — tín hiệu sống chung cho mọi extension, không chỉ Pinterest.**
`origin_is_allowed` (`lib.rs:4953-4960`) đã chấp nhận origin `chrome-extension://` và
`safari-web-extension://` trên cổng 47653 — hạ tầng auth/CORS đã có, chỉ thiếu route. Đề xuất:

- Route mới trên cùng server 47653 (không mở port mới, đúng tinh thần "chỉ một cửa cho extension"
  mà `docs/design/mcp-server-contract.md` §2 đặt ra cho use case khác): extension gửi một ping nhẹ
  khi load (`POST` tới path mới, ví dụ `/handshake`, body `{"extensionId":"chrome"|"safari"}`),
  validate theo đúng khuôn `validate_connection_payload` đang làm cho Pinterest (enum đóng, từ
  chối field lạ).
- Backend emit event mới (ví dụ `kira:extension-handshake`) với `{target, at}`, lưu vào state
  tương tự `CaptureContextState`/kho Pinterest hiện tại, đọc được từ frontend bằng một lệnh mới
  hoặc gộp vào `get_extension_install_status` (thêm field `lastHandshakeAt: string | null` vào
  `ExtensionTargetStatus`).
- Phía extension (`apps/extension/`) cần gọi route này khi background script khởi động — việc
  này ngoài phạm vi spec này (không sửa code app/extension), chỉ nêu yêu cầu.

**Không cần thêm gì khác:** 4 bước còn lại dùng nguyên lệnh đã có, không thiếu API nào.

## 6. Việc code sẽ cần làm (ngoài phạm vi đặc tả này, ghi lại để Worker/UI-UX nhận việc)

- Vendor component `progress-steps` (hoặc tương đương) từ Untitled UI React, hiện chưa có trong
  `components/base/` (xem §3.5).
- Tách phần render một dòng extension-target trong `SettingsCaptureTab.tsx:91-157` thành component
  dùng chung, để bước 3 không copy JSX.
- Đổi copy nút "Đặt lại onboarding" → "Khởi động lại onboarding" (`settings.advanced.resetOnboarding`)
  nếu chốt hành vi mới ở §3.3 không tự mở Settings dialog phía sau nữa.
- Viết `OnboardingStateV2` + hàm di trú từ v1 (`main.tsx`, khu vực quanh dòng 20507).
- Route `/handshake` + field `lastHandshakeAt` (xem §5.2), cần người làm backend (`lib.rs`) nhận.

## 7. Mockup

Specimen HTML tĩnh: `docs/design/onboarding/wizard-specimen.html` — dựng cả 5 bước bằng token
màu dark/light thật của app (không phải màu minh hoạ), chạy được trong trình duyệt không cần app.
Ảnh chụp gửi kèm trong report. Không chạy `impeccable critique` trong lượt này (ngoài phạm vi
"đặc tả, chưa code" của task) — để lại cho lượt sau nếu Orchestrator muốn.

## 8. Câu hỏi mở cho user/Orchestrator

1. **Nút "Đóng"/"Bỏ qua tất cả" ở góc wizard:** có cho thoát hẳn onboarding giữa chừng (không chỉ
   bỏ qua từng bước) không, hay bắt buộc đi hết 5 bước (dù mỗi bước tự thân bỏ qua được)? Đặc tả
   này giả định có, vì ép xem hết 5 màn dù muốn bỏ qua hết mâu thuẫn với nguyên tắc 1.
2. **Thứ tự 5 bước có cố định không**, hay cho nhảy tự do qua thanh tiến độ (đặc tả này chọn cho
   nhảy tự do, §3.5) kể cả tới bước chưa "mở khoá" (ví dụ bước 5 AI-draft phụ thuộc bước 2)?
3. **`kira.onboarding.v1.completed` có người dùng nào đang dở dang** (đã thấy overlay cũ, chưa bấm
   "Bắt đầu") **cần xử lý riêng** ngoài hai trường hợp đã tính (đã hoàn tất / chưa từng thấy) không?
