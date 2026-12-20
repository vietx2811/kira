# KIRA onboarding wizard — đặc tả

Status: đặc tả, chưa code. Viết theo brief Orchestrator ("app cần có onboarding giúp người dùng
setup mọi thứ từ extension cho đến AI connect một cách thuận lợi"), để Worker/UI-UX triển khai sau.
Mockup kèm theo ở `docs/design/onboarding/` (xem §7). Bước 3 (§4.3) đã cập nhật theo
`docs/research/2026-12-21-audit-extension.md` (QA Extension) và hai task song song
`backend/extension-presence`/`worker/extension-fixes` — xem đầu §4.3 và §5.2.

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

**Cập nhật sau audit `docs/research/2026-12-21-audit-extension.md`** (Orchestrator giao QA
Extension, dùng làm đầu vào cho đúng bước này — xem mục 1 "hành trình người dùng mới" và mục 4
"danh sách điều onboarding cần kiểm hộ" của báo cáo đó). Hai task đã giao song song, bước này đặc
tả theo đúng mặt bằng sau khi chúng xong, không theo hiện trạng `d4b7cc0`:

- **Backend** (`backend/extension-presence`): sửa P0 phát hiện Chrome (đọc `Secure Preferences`
  thay vì chỉ `Preferences`, khớp `location == 4`, trạng thái tắt theo `disable_reasons`), thêm
  cờ `stale_path` (entry nạp từ đường dẫn bản cũ, cần "khởi động lại Chrome hoặc bấm Reload"),
  thêm `GET /ping` + command `get_extension_presence` → `{lastSeenAtMs, browser}` + event
  `kira:extension-seen`, sửa `open_extension_install_target` mở đúng `chrome://extensions`, đổi
  `status.detail` từ chuỗi tiếng Anh cứng sang **mã trạng thái** để frontend tự dịch (trước đó
  spec này gọi nhầm là "đã là câu người đọc được từ Rust" — không còn đúng sau task này).
- **Worker** (`worker/extension-fixes`): extension tự gọi `/ping` khi service worker khởi động,
  tách ba kết quả `sent`/`queued`/`rejected` cho toast capture, đồng bộ ngôn ngữ thông báo extension
  theo ngôn ngữ app.

**Mục tiêu:** cài, bật Chrome và/hoặc Safari, xác nhận **extension thực sự nói chuyện được với
app** (không chỉ "nằm trong profile trình duyệt").

**"Đã kết nối" định nghĩa lại:** không còn là `installed && !disabled` (chỉ chứng minh file nằm
đúng chỗ, đúng như audit 2.1/2.4 chỉ ra — một entry có thể nằm trong profile mà service worker
chết, hoặc cổng 47653 bị tiến trình khác chiếm). Bước này coi "đã kết nối" là có
`get_extension_presence` trả `lastSeenAtMs` gần đây (ngưỡng đề xuất: trong 5 phút, đủ cho một lần
mở tab bất kỳ sau khi cài vì extension tự ping lúc khởi động) **và** `browser` khớp target đang
xét. `installed` (đĩa) vẫn hiển thị, nhưng chỉ là bước trung gian "đã cài, đang chờ xác nhận",
không phải đích.

**Trạng thái thật:**

- `get_extension_install_status` (đã sửa P0/P1): `ExtensionInstallStatus { chrome, safari:
  ExtensionTargetStatus }`, `ExtensionTargetStatus` có thêm `stalePath: boolean` ngoài
  `{installed, disabled, available, detail, installPath}`. `detail` giờ là mã trạng thái
  (`'not_detected' | 'detected' | 'disabled' | ...`, tên chính xác theo PR của Backend, cần đồng
  bộ khi họ xong), dịch qua bảng `t('extension.status.<code>')` thay vì hiển thị thẳng.
- `get_extension_presence(target)` → `{lastSeenAtMs: number | null, browser: 'chrome' | 'safari'
  | null}`, cùng event sống `kira:extension-seen` để cập nhật badge không cần người dùng bấm làm
  mới (giống cách `kira:connection` đã làm cho Pinterest).
- Safari cụ thể có **ba mức**, không phải hai: "Đã đăng ký" (`pluginkit`, tức `installed` hiện
  tại) → "Đã bật" (người dùng tự bật ở Safari > Cài đặt > Tiện ích mở rộng, app không có cách
  kiểm trực tiếp trạng thái bật/tắt) → "Đang hoạt động" (`lastSeenAtMs` gần đây với `browser ===
  'safari'`). Vì app không kiểm được mức giữa, hiển thị chỉ hai mốc: "Đã đăng ký" (badge xám) và
  "Đang hoạt động" (badge xanh, chỉ khi có presence), bỏ qua mốc giữa trong UI nhưng nhắc bằng
  copy (xem dưới).
- Nút "Thử chụp một ảnh mẫu" (mới, theo đề xuất audit 2.4(c)): app mở một trang mẫu dựng sẵn
  (asset tĩnh đi kèm app, không phải URL ngoài) và chờ một `capture` tới qua cổng 47653 trong một
  khoảng timeout ngắn (ví dụ 20 giây). Đây là phép thử round-trip đầy đủ nhất hiện có (hơn cả
  presence ping, vì chứng minh cả quyền trang web lẫn đường capture), đặc biệt quan trọng cho
  Safari (bước duy nhất phát hiện được "đã cấp quyền trên mọi trang web" chưa, vì app không đọc
  được quyền extension của Safari trực tiếp).

**Trạng thái UI (3 trạng thái):**

| Trạng thái | Khi nào | Hiển thị |
|---|---|---|
| Đang kiểm | Sau khi cài, đang chờ `kira:extension-seen` đầu tiên, hoặc đang chờ kết quả "Thử chụp" | Badge xám "Đang chờ xác nhận", spinner trên nút "Thử chụp" nếu đang bấm |
| OK | `get_extension_presence` có `lastSeenAtMs` trong ngưỡng, khớp `browser` | Badge xanh "Đang hoạt động" + "Thấy lần cuối {thời gian}" |
| Lỗi, kèm cách sửa | Chưa cài (`detail` dịch từ mã trạng thái); đã cài nhưng chưa thấy presence sau một thời gian dài; Safari đã đăng ký nhưng "Thử chụp" timeout (dấu hiệu rõ nhất của thiếu quyền trang web) | Với Chrome: hướng dẫn cài đầy đủ (xem dưới). Với Safari không thấy presence: gợi ý cụ thể "mở Safari > Cài đặt > Tiện ích mở rộng, bật KIRA, rồi vào trang Cho phép trang web, chọn Luôn cho phép trên mọi trang web" |

**Hướng dẫn cài Chrome, đủ bước (audit mục 1 liệt kê thiếu, bước 8/9/10 cũ không nói rõ):**
sao chép đường dẫn → mở `chrome://extensions` (nút đã sửa, nếu vẫn lỗi hiện thông báo thật thay
vì im lặng) → bật Developer mode → Load unpacked → **trong hộp thoại chọn thư mục, bấm
Cmd+Shift+G rồi dán đường dẫn** (bước hay bị bỏ sót vì thư mục đích là thư mục ẩn,
`~/Library/Application Support/...`) → Chọn → **ghim icon extension lên thanh công cụ Chrome**
(bước cuối audit liệt kê còn thiếu) → quay lại KIRA, bấm "Thử chụp một ảnh mẫu" để xác nhận thay
vì chỉ tin huy hiệu "Đã cài".

**Phím tắt cần nêu ngay trong bước này** (audit: hiện không có chỗ nào trong app nói, chỉ nằm
trong code comment): nêu cách dùng chính là nút hover khi rê chuột vào ảnh, Alt+chuột phải, và
hai phím tắt **Alt+Shift+K** (lưu ảnh đang trỏ chuột) / **Alt+Shift+P** (lưu cả trang) — không chỉ
mô tả "kéo ảnh vào node" như copy cũ (`main.tsx:1584`, đã lạc hậu so với cách dùng hiện tại).

Pinterest xuất hiện trong bước này như một mục phụ, **đặt sau** phần Extension (khác thứ tự hiện
tại của `SettingsCaptureTab.tsx`, nơi Pinterest đứng trước — audit 2.7 chỉ ra đây là thứ tự sai vì
Pinterest phụ thuộc dữ liệu từ extension; nên sửa luôn thứ tự ở Settings khi làm, không chỉ ở
wizard, để hai nơi nhất quán). Dùng nguyên `pinterestConnectionStatus`/`onOpenPinterestLogin`,
badge + "Thấy lần cuối" y hệt `SettingsCaptureTab.tsx:54-77`. Không chặn bước này vì Pinterest:
badge "Chưa rõ" là trạng thái bình thường cho người không dùng Pinterest.

**Copy mới:**

| key | en | vi |
|---|---|---|
| `onboarding.step.extension.title` | Browser extension | Extension trình duyệt |
| `onboarding.step.extension.hint` | Install it to pull images from Chrome or Safari straight onto your board. | Cài để kéo ảnh từ Chrome hoặc Safari thẳng vào board. |
| `onboarding.step.extension.active` | Active, last seen {time} | Đang hoạt động, thấy lần cuối {time} |
| `onboarding.step.extension.waiting` | Installed. Waiting for the first confirmation. | Đã cài. Đang chờ xác nhận lần đầu. |
| `onboarding.step.extension.tryCapture` | Try a sample capture | Thử chụp một ảnh mẫu |
| `onboarding.step.extension.tryCapture.failed` | No capture arrived. On Safari, check the website permission below. | Chưa thấy ảnh nào tới. Trên Safari, kiểm quyền trang web bên dưới. |
| `onboarding.step.extension.chrome.pasteShortcut` | In the folder picker, press Cmd+Shift+G and paste the path | Trong hộp thoại chọn thư mục, bấm Cmd+Shift+G rồi dán đường dẫn |
| `onboarding.step.extension.chrome.pinIcon` | Pin the extension icon to your toolbar | Ghim icon extension lên thanh công cụ |
| `onboarding.step.extension.shortcuts` | Hover an image and press Alt+Shift+K, or Alt+Shift+P to save the whole page | Rê chuột vào ảnh rồi bấm Alt+Shift+K, hoặc Alt+Shift+P để lưu cả trang |
| `onboarding.step.extension.safari.registered` | Registered, not yet active | Đã đăng ký, chưa hoạt động |
| `onboarding.step.extension.safari.allowAllSites` | In Safari > Settings > Extensions, turn KIRA on, then allow it on every website | Trong Safari > Cài đặt > Tiện ích mở rộng, bật KIRA, rồi cho phép trên mọi trang web |

**Component kit:** tái dùng gần nguyên khối JSX của `SettingsCaptureTab.tsx` (Badge, Button,
Tooltip, `<details>` cho các bước cài Chrome) — đề xuất tách phần render một target extension
thành component dùng chung giữa Settings và wizard thay vì copy JSX (xem §6 việc cần làm). Thêm
mới so với bản Settings hiện tại: nút "Thử chụp một ảnh mẫu" (`Button` + `Badge` trạng thái chờ).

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

## 5. Backend: đã có, đang làm, và còn thiếu

### 5.1 Đã có (grep `lib.rs`, không cần đụng)

| Lệnh | Dùng ở bước |
|---|---|
| `test_ai_provider` | 2 |
| `codex_login` / `codex_cancel_login` / `codex_logout`, sự kiện `codex://login` | 2 |
| `claude_code_open_login_terminal` | 2 |
| MCP server start/stop/copy-config (đứng sau `SettingsMcpSection`, đã merge trong task MCP Settings trước) | 4 |
| Lưu/đọc `~/.creative-os/user.json` (qua `personaStore.ts`) | 1 |

### 5.2 Đang làm (song song với đặc tả này, xem đầu §4.3)

Hai task Orchestrator đã giao sau audit extension, bước 3 ở §4.3 đặc tả theo kết quả của chúng,
**không theo hiện trạng `d4b7cc0`**:

| Việc | Nhánh | Thay cho |
|---|---|---|
| Sửa phát hiện Chrome (đọc `Secure Preferences`, `stale_path`), endpoint `GET /ping`, **mọi request tới từ origin extension cập nhật presence** (không chỉ `/ping` — `/context`, `/capture` cũng tính), command `get_extension_presence` → `{lastSeenAtMs, browser}` + event `kira:extension-seen`, mở đúng `chrome://extensions`, `status.detail` thành mã trạng thái | `backend/extension-presence` | Thay hẳn đề xuất `/handshake`+`lastHandshakeAt` ở bản spec trước — đây là tên lệnh/event thật đang được code, dùng tên này khi triển khai wizard |
| Extension tự ping khi khởi động, tách `sent`/`queued`/`rejected` cho toast, đồng bộ ngôn ngữ thông báo | `worker/extension-fixes` | — |
| `get_extension_install_status` / `open_extension_install_target` / `sync_chrome_extension_dist_command` (đã có từ trước, không đổi chữ ký ngoài field mới) | hiện có | 3 |
| `kira:connection` event (chỉ `service: "pinterest"`, `lib.rs:4877-4889`) | hiện có | 3 (mục phụ Pinterest) |

**Người triển khai wizard cần đồng bộ lại §4.3 với PR thật của hai nhánh trên** (tên field,
ngưỡng thời gian "gần đây" cho `lastSeenAtMs`, danh sách mã trạng thái của `status.detail`) trước
khi code — spec này viết theo mô tả nhiệm vụ của Orchestrator, chưa đọc diff thật của hai nhánh đó
(ngoài phạm vi phiên làm việc này, hai task đang chạy song song, chưa có PR để đọc).

**Việc thêm "Thử chụp một ảnh mẫu" (§4.3) chưa nằm trong hai task trên — cần giao riêng:** cần
một trang mẫu tĩnh đi kèm app (asset, không phải URL ngoài) và một cách app chờ capture tới trong
một khoảng timeout ngắn rồi báo kết quả, tận dụng route `/capture` đã có (không cần route mới
riêng cho việc này, chỉ cần frontend biết chờ và timeout).

**Không còn gì khác thiếu:** bước 1, 2, 4, 5 dùng nguyên lệnh đã có, không thiếu API nào.

## 6. Việc code sẽ cần làm (ngoài phạm vi đặc tả này, ghi lại để Worker/UI-UX nhận việc)

- Vendor component `progress-steps` (hoặc tương đương) từ Untitled UI React, hiện chưa có trong
  `components/base/` (xem §3.5).
- Tách phần render một dòng extension-target trong `SettingsCaptureTab.tsx:91-157` thành component
  dùng chung, để bước 3 không copy JSX.
- Đổi copy nút "Đặt lại onboarding" → "Khởi động lại onboarding" (`settings.advanced.resetOnboarding`)
  nếu chốt hành vi mới ở §3.3 không tự mở Settings dialog phía sau nữa.
- Viết `OnboardingStateV2` + hàm di trú từ v1 (`main.tsx`, khu vực quanh dòng 20507).
- Đồng bộ §4.3/§5.2 với PR thật của `backend/extension-presence` và `worker/extension-fixes` khi
  hai nhánh đó xong (tên field, ngưỡng "gần đây" của `lastSeenAtMs`, danh sách mã trạng thái).
- Trang mẫu + cơ chế chờ/timeout cho nút "Thử chụp một ảnh mẫu" (§4.3, §5.2) — chưa nằm trong hai
  task đang chạy, cần giao riêng.
- Đổi thứ tự Pinterest/Extension trong `SettingsCaptureTab.tsx` (đặt Extension trước, theo audit
  2.7) để khớp thứ tự wizard chọn ở §4.3, tránh hai nơi lệch nhau.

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
