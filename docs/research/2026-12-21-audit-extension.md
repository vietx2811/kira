# Audit đường extension: từ bản release tới ảnh đầu tiên

**Câu hỏi:** Một người dùng mới cài bản release (zip có installer) đi tới lần lấy ảnh đầu tiên thì lạc ở đâu? App biết extension đã kết nối bằng cách nào? Onboarding cần kiểm hộ người dùng những gì?

**Người yêu cầu:** Orchestrator (giao 2026-12-21), làm đầu vào cho UI/UX đang đặc tả wizard onboarding.

**Commit đã kiểm chứng:** `d4b7cc0` (main, 2026-12-13), worktree `qa-ext/audit-2026-12-21`. Bản release kiểm là `release/KIRA-1.2.0-macos-arm64.zip`.

**Kết luận ngắn:**
1. **App không thể biết Chrome đã cài extension.** `detect_chrome_extension_status` chỉ đọc `Preferences`, nhưng Chrome ghi extension unpacked vào `Secure Preferences`. Đo trên máy này: KIRA đang chạy trong Chrome Default, entry nằm trong `Secure Preferences`, `Preferences` có 0 entry extension. Hệ quả: onboarding luôn nói "Chưa cài" và Settings luôn nói "Không phát hiện" (P0).
2. **App không có tín hiệu "extension đang sống".** Chỉ có `POST /connection` cho Pinterest và chỉ khi có tab Pinterest mở. Chưa có heartbeat hay "thấy lần cuối" cho chính extension (P1). Wizard phải dựa vào một việc thật: lần chụp đầu tiên, hoặc một ping mới.
3. **Chrome cần khoảng 9 thao tác tay và 2 chỗ lạc chắc chắn:** nút "Mở chrome://extensions" (không có app nào nhận scheme `chrome:` trên macOS, suy từ LaunchServices, chưa chạy lệnh) và hộp thoại chọn thư mục của macOS (cần Cmd+Shift+G để dán đường dẫn, bước này không được nói).
4. **Safari: "Đã cài" nghĩa là "đã đăng ký với hệ thống", không phải "đã bật" hay "đã cấp quyền site".** Safari không có bước nào trong app dẫn người dùng qua "Cho phép trên mọi trang web". Chưa tái hiện được (không đụng extension Safari đang cài của user).
5. **Khi app tắt, hàng chờ + badge đã có** (code đọc được), nhưng thông báo trên trang vẫn nói "Mở Kira App để sử dụng tính năng này", nghe như chưa lưu. Còn một lỗi thật: ô `pendingCapture` cũ không bao giờ được dọn từ popup, nên popup có thể hiện lại ảnh cũ thay vì trang đang mở (P1, đọc code, chưa tái hiện trong trình duyệt).

**Cách đọc nhãn bằng chứng:** `[Đo]` tôi đã chạy và thấy. `[Code]` đọc trong repo, kèm `file:dòng`, **chưa tái hiện**. `[Suy]` suy luận, chưa kiểm.

**Giới hạn:** Không điều khiển Chrome hay Safari của user, không `open` bất cứ thứ gì (sẽ chiếm màn hình). Không chạy KIRA (bản cài trong `/Applications` là 1.1.0, cổng 47653 không có tiến trình nghe). Pinterest chỉ kiểm trạng thái **chưa đăng nhập** trong Browser pane của tôi; trạng thái đã đăng nhập thuộc việc của user và chưa kiểm. Chưa nạp extension vào Chrome headless để tái hiện các lỗi `[Code]`: bước tái hiện bên dưới viết cho QA chạy.

---

## 1. Hành trình của người dùng mới, từng bước

| # | Bước | Nơi | Có thể lạc ở đâu |
|---|---|---|---|
| 1 | Giải nén zip, bấm đúp `Install KIRA.command` | Finder | macOS chặn file chưa notarize. HUONG-DAN có hướng xử lý, nhưng nằm trong file `.md` mà người dùng đang bị chặn chưa mở được |
| 2 | Terminal tự cài, ký, `pluginkit -a` (Safari), mở KIRA | `Install KIRA.command` | Có thể hỏi mật khẩu sudo. Lời nhắn cuối chỉ nói "mở KIRA → Cài đặt, tab cài extension Chrome", không nói tab tên gì (tab tên **Lấy ảnh**, `main.tsx:1559`) |
| 3 | KIRA mở, hiện onboarding | `main.tsx:9610` | Dòng "Lấy ảnh từ trình duyệt" hiện **Chưa cài** dù đã cài (lỗi P0 bên dưới) |
| 4 | Bấm Cài đặt → mở Settings > Lấy ảnh | `SettingsCaptureTab.tsx` | **Pinterest "Kết nối" nằm trên cùng**, trước phần Extension mà nó phụ thuộc (dòng 45). Bước cài nằm trong `<details>` đóng sẵn |
| 5 | Mở rộng "Các bước cài đặt", bấm **Sao chép đường dẫn** | `SettingsCaptureTab.tsx:104` | Đường dẫn là `~/Library/Application Support/vxstudio.kira/extension/chrome-dist` (thư mục ẩn) |
| 6 | Bấm nút icon "Mở chrome://extensions" | cùng file | `open chrome://extensions` không có handler (mục 2.3). Lỗi không hiện ở đâu |
| 7 | Trong Chrome: tự mở trang extensions, bật Developer mode | Chrome | Công tắc ở góc trên phải, nhỏ |
| 8 | Bấm "Load unpacked", dán đường dẫn | Hộp thoại chọn thư mục macOS | Muốn dán phải bấm **Cmd+Shift+G**; không có trong hướng dẫn. Thư mục ẩn nên không duyệt tới được |
| 9 | Chọn xong, quay lại KIRA, bấm nút làm mới | Settings | Vẫn **Không phát hiện** (P0). Người dùng nghĩ mình làm sai |
| 10 | Lần chụp đầu tiên | Trang web bất kỳ | Phải biết có nút hover, Alt+chuột phải, Alt+Shift+K/P; không có chỗ nào trong app nói |

Số thao tác tay riêng cho Chrome: 9 (bước 4 đến 9, cộng 3 bước phụ: mở rộng, Cmd+Shift+G, Enter). Safari: 2 (bật trong Cài đặt Safari, cho phép trang web), nhưng bước thứ hai không được hướng dẫn.

---

## 2. Phát hiện, xếp theo mức

Mức: **P0** chặn hoàn thành onboarding hoặc báo sai trạng thái. **P1** làm người dùng mới lạc hoặc mất dữ liệu. **P2** sai/khó hiểu nhưng có đường vòng. **P3** vặt hoặc bảo trì.

### P0

#### 2.1 Phát hiện Chrome không bao giờ dương tính trên Chrome hiện đại `[Đo]`
- **Code:** `lib.rs:3861` `detect_chrome_extension_status` đọc `Preferences` của mỗi profile (`chrome_preferences_paths`, `lib.rs:3936`: `entry.path().join("Preferences")`).
- **Thực tế (Chrome 159.0.8154.108, máy này):**

  | Profile | `Preferences`: số entry extension | `Secure Preferences`: số entry | KIRA |
  |---|---|---|---|
  | Default | **0** | 40 | **1 entry**, `location: 4` (unpacked), `path: /Applications/KIRA.app/Contents/Resources/extension/dist` |
  | Profile 3 | 0 | 8 | không |
  | Profile 4 | 0 | 9 | không |

  Chuỗi `KIRA` xuất hiện 0 lần trong mọi `Preferences`, 1 lần trong `Secure Preferences` của Default. Đối chứng cho thấy phép đọc có dữ liệu thật: `Secure Preferences` Default đọc được 40 entry, nên "0 trong `Preferences`" không phải do đọc hỏng.
- **Hệ quả:** `installed` luôn `false` trên Chrome này → onboarding `onboarding.capture.missing`, Settings badge "Không phát hiện trên N profile Chromium" (`lib.rs:3886`, chuỗi tiếng Anh).
- **Phát hiện bị vô hiệu thứ hai:** `extension_disabled_in_preferences` (`lib.rs:3830`) cần `state == 0` và `manifest.name` chứa "KIRA". Entry thật **không có** khóa `state` và **không có** `manifest` (khóa có: `disable_reasons`, `location`, `path`, `commands`...). Cả hai nhánh khớp (theo path, theo tên) đều không thể bắn. Trạng thái "đã tắt" **chưa quan sát được** (entry đang bật có `disable_reasons: []`); tôi chỉ chứng minh được nhánh hiện tại không thể đúng.
- **Tái hiện:** `python3 -I -c` đọc `Secure Preferences` của profile đang dùng, đếm `extensions.settings` có `path` chứa `kira`, so với cùng phép đếm trên `Preferences`.
- **Đề xuất cho Backend:** đọc cả `Secure Preferences` (và `Preferences` làm dự phòng); khớp theo `location == 4` và `path` kết thúc bằng `extension/dist` hoặc `chrome-dist`, không chỉ đường dẫn bản mirror; trạng thái tắt theo `disable_reasons` không rỗng. Thêm test với một fixture lấy từ entry thật (đã ẩn token).

#### 2.2 Entry đang tải từ đường dẫn cũ, không khớp đường dẫn mới `[Đo]`
Cùng entry trên: Chrome nạp từ `/Applications/KIRA.app/Contents/Resources/extension/dist` (cách của bản 1.1.0). Bản 1.2.0 mirror sang `~/Library/Application Support/vxstudio.kira/extension/chrome-dist` lúc khởi động (`lib.rs:5887`) và `extension_dist_path` ưu tiên đường dẫn đó (`lib.rs:3981`). Phát hiện khớp `contents.contains(path_string)` với đường dẫn **mới**, nên người dùng cũ đã cài theo cách cũ vẫn bị coi là chưa cài, kể cả khi 2.1 được sửa. Đồng thời họ đang chạy extension 1.1.0 cho tới khi **khởi động lại Chrome hoặc bấm Reload** ở `chrome://extensions`: bước này không được nói ở đâu (HUONG-DAN, installer, Settings), vì Chrome không tự nạp lại extension unpacked khi file đổi `[Suy]`.

### P1

#### 2.3 Nút "Mở chrome://extensions" gần như chắc chắn không mở được gì `[Suy]`
- **Code:** `open_extension_install_target("chrome")` → `open_system_target("chrome://extensions")` → `Command::new("open").arg("chrome://extensions")` (`lib.rs:636`, `4244`).
- **Đo gián tiếp:** dump LaunchServices (`lsregister -dump`, 353 816 dòng) không có app nào khai báo scheme `chrome:`; chỉ có `google-chrome:` (2 lần) và `x-apple.systempreferences:` (2 lần, đối chứng cho thấy dump đọc được binding thật). `open` với scheme không ai nhận trả lỗi, và Chrome xử lý `chrome://` nội bộ chứ không đăng ký với hệ điều hành. **Tôi không chạy `open`** vì nếu sai giả định nó sẽ bật Chrome lên trước màn hình user.
- **Lỗi không hiện ra:** `handleExtensionInstallAction` (`main.tsx:6037`) `await openNativeExtensionInstallTarget(...)` không `try/catch`. Một `invoke` bị reject nghĩa là promise lỗi chưa xử lý, người dùng chỉ thấy nút "không làm gì".
- **Đề xuất:** dùng `open -a "Google Chrome" chrome://extensions` (đã biết hoạt động theo cách người dùng macOS hay làm, cần QA xác nhận), hoặc `open -b com.google.Chrome`; bắt lỗi và hiện "Hãy mở Chrome, gõ chrome://extensions". Nếu mặc định của user là Safari, chọn đúng trình duyệt có entry (đã biết từ `matched_profile`).

#### 2.4 Không có tín hiệu "extension đang sống" `[Code]`
- App chỉ có hai đường nhận từ extension: `POST /capture` và `POST /connection` (`lib.rs:4970` `parse_capture_http_request`). `GET /context` được extension gọi thường xuyên (`background.ts:74`, mỗi lần mở drop pad) nhưng **không ghi lại** là đã có người gọi.
- Cái duy nhất gần "thấy lần cuối" là hàng Pinterest, nó chỉ cập nhật khi có tab `pinterest.com` mở (`content.ts:1324`).
- **Hệ quả cho wizard:** không thể hiện "Extension đã kết nối" ngoài việc chờ ảnh đầu tiên. Phát hiện bằng file (mục 2.1) chỉ nói extension *nằm trong profile*, không nói nó *chạy được* (ví dụ service worker lỗi, hoặc app khác chiếm cổng 47653: server dùng `TcpListener::bind` một địa chỉ cố định, chưa kiểm khi cổng bận).
- **Đề xuất:** (a) mọi request từ origin extension (`context`, `capture`, `connection`) cập nhật `lastExtensionSeenAt` + origin (loại trình duyệt: `chrome-extension://` hay `safari-web-extension://`) trong state native, và phát một event; Settings hiện "Thấy lần cuối 2 phút trước (Chrome)". (b) Thêm `GET /ping` mà extension gọi khi service worker khởi động (đã có `onInstalled`, `background.ts:104`). (c) Wizard có nút "Thử chụp một ảnh mẫu": app tự mở trang thử (ảnh nằm sẵn trong app) và chờ capture tới.

#### 2.5 Toast "Mở Kira App" gộp hai tình huống khác nhau, và còn rò một ô `pendingCapture` cũ `[Code]`
- `content.ts:1165` `sendCapture`: `postCapture` trả `response?.ok === true`; nhưng background trả `ok: result === 'sent'` (`background.ts:238`), tức cả `unreachable` (app tắt) lẫn `rejected` (app mở nhưng từ chối payload, ví dụ HTTP 400) đều thành `ok: false`. Content script luôn toast **"Mở Kira App để sử dụng tính năng này"**. Khi app đang mở và từ chối, thông báo sai và chỉ dẫn người dùng làm điều họ đang làm.
- Cùng lúc, nhánh thất bại ghi `pendingCapture` vào `chrome.storage.local` (`content.ts:1173`), còn background cũng đưa vào hàng chờ khi app tắt (`background.ts:236`). Hai bản lưu cho một ảnh.
- `popup.ts:81` đọc `pendingCapture` **trước** khi chụp trang đang mở, và popup **không bao giờ xoá** nó (chỉ `drag-window.ts:189` xoá, sau khi gửi từ cửa sổ kéo). Sau một lần thất bại, mỗi lần bấm icon trên thanh công cụ sẽ hiện ảnh cũ thay vì trang đang xem, cho tới khi gửi qua drag window.
- `sendOrStageCapture` (`background.ts:279`, đường menu chuột phải và phím tắt) còn làm: enqueue (nếu app tắt) **và** ghi `pendingCapture` **và** `chrome.action.openPopup()`. Người dùng thấy popup mở ra với ảnh cũ; nếu bấm Gửi, ảnh vào app (nếu mở) rồi hàng chờ gửi **thêm một lần nữa**; chống trùng của app chỉ 5 giây (`main.tsx:handleKiraCapture`).
- **Tái hiện (QA):** (1) tắt KIRA. (2) Nạp extension, mở một trang có ảnh, Alt+chuột phải vào ảnh. (3) Kỳ vọng: badge `1` trên icon, toast nói đã giữ lại. Thực tế: toast "Mở Kira App…". (4) Bấm icon extension trên một trang **khác** → popup hiện ảnh bước 2. (5) Mở KIRA, đợi 1 đến 3 phút → ảnh vào app theo hàng chờ; gửi lần nữa từ popup → bản trùng.
- **Đề xuất:** tách ba kết quả (`sent`, `queued`, `rejected`) từ background tới content; toast "Đã giữ lại, sẽ gửi khi KIRA mở" khi `queued`, hiện lý do khi `rejected`; bỏ ô `pendingCapture` cũ khỏi các đường mới, hoặc xoá nó khi popup đã hiện nó một lần.

#### 2.6 Safari: "Đã cài" không có nghĩa là dùng được `[Code]`
- `detect_safari_extension_status` (`lib.rs:3899`) chỉ hỏi `pluginkit -m -p com.apple.Safari.web-extension` và tìm chuỗi bundle. Chú thích trong code thừa nhận pluginkit báo "đã đăng ký" chứ không báo "đã bật". Installer cũng `pluginkit -a` ngay lúc cài, nên **ngay sau cài, status đã là "Đã cài"** dù người dùng chưa bật gì. Onboarding hiển thị "Đã cài trên Safari" (`main.tsx:9591`).
- Còn thiếu các bước Safari cần: (1) bật KIRA ở Safari → Cài đặt → Tiện ích mở rộng; (2) **cấp quyền trang web** (nội dung chạy trên `http://*/*` và `https://*/*`, và `host_permissions` tới `http://127.0.0.1:47653/*`): Safari yêu cầu người dùng bấm "Cho phép" mỗi trang hoặc "Luôn cho phép trên mọi trang web". Không có chỗ nào trong app hay HUONG-DAN nhắc tới việc này. Nếu quyền cho `127.0.0.1` không được cấp, extension nhìn như bị hỏng (toast "Mở Kira App" dù app đang mở) `[Suy]`.
- **Chưa tái hiện được**: yêu cầu không đụng extension Safari đang cài của user, và cần điều khiển Safari. Cần QA có quyền, trên máy sạch hoặc profile Safari riêng.
- **Đề xuất:** với Safari, nói "Đã đăng ký" (chưa phải "Đã bật"), và chỉ chuyển sang "Đang hoạt động" khi `lastExtensionSeenAt` (mục 2.4) có origin `safari-web-extension://`. Wizard thêm bước 2 "Cho phép trên mọi trang web" kèm ảnh chụp cửa sổ Safari.
- **Chưa kiểm:** URL `x-apple.systempreferences:com.apple.Safari-Settings.extension` (`lib.rs:637`) có mở đúng ngăn trên bản macOS này không (scheme `x-apple.systempreferences` có handler, nhưng anchor cụ thể chưa thử); Safari có hỗ trợ `commands`, `alarms`, `action.setBadgeText` như extension giả định không.

### P2

#### 2.7 Pinterest
- `[Đo]` **Logic phát hiện "chưa đăng nhập" đúng trên DOM thật.** Tôi chạy nguyên văn các hàm `findControlByAccessibleName` / `findProfileAvatarControl` (`content.ts:1283` đến `1305`) trong Browser pane tại `https://www.pinterest.com/` (2026-12-21, chưa đăng nhập, `lang="en"`): có `<header>`, nút "Log in" và "Sign up", không có avatar → `signal = false`. Chú thích trong code nói "chưa kiểm trên DOM thật" (`content.ts:1265`): nay nhánh logged-out đã được kiểm.
- **Chưa kiểm:** nhánh `logged in` (cần đăng nhập, việc của user). Cẩn thận: tiêu chí avatar là "link/button đầu tiên trong `header` có `img[alt]` khác rỗng", và trang chưa đăng nhập không có (đã đo); trang đã đăng nhập có thể có logo với `alt`, khiến `hasProfileControl` đúng mà không phải avatar `[Suy]`.
- **Ngôn ngữ:** chỉ khớp nhãn tiếng Anh và tiếng Việt (`PINTEREST_LOG_IN_LABELS`). Pinterest ở ngôn ngữ khác trả `null` → "Chưa rõ" mãi mãi (đúng chủ ý "không đoán", nhưng người dùng sẽ không hiểu vì sao).
- **Trạng thái không bao giờ hết hạn:** `PinterestConnectionKnowledge` chỉ có `loggedIn` + `lastSeenAt`; `formatConnectionLastSeen` hiện "Thấy lần cuối 3 tháng trước" nhưng huy hiệu vẫn xanh "Đã đăng nhập". Người dùng đăng xuất ở trình duyệt khác thì app không biết (`main.tsx:1863` lưu vào localStorage app-wide).
- **Lệch trình duyệt:** "Mở Pinterest để đăng nhập" dùng `open_external_url` (trình duyệt mặc định, `lib.rs`), mà extension có thể nằm ở trình duyệt khác. Nếu mặc định là Safari và extension nằm ở Chrome, đăng nhập xong app không bao giờ biết.
- **Thứ tự UI:** hàng Pinterest nằm **trên** phần cài extension (`SettingsCaptureTab.tsx:45` so với `:80`), mà nó cần extension chạy mới có dữ liệu. Người mới thấy "Chưa rõ" + nút đăng nhập trước khi có extension.
- **Tải bản lớn:** chỉ `pinimg.com` được đổi sang `/originals/` (đã nêu ở báo cáo 2026-11-09); không thay đổi trong lần audit này.

#### 2.8 Thông báo của extension trộn tiếng Anh và tiếng Việt, không theo ngôn ngữ app `[Code]`
Trong `content.ts`: "Saved to KIRA" (EN, dòng 1168), "Hover an image first" (EN, 149), "Mở Kira App để sử dụng tính năng này" (VI, 536 và 1174), "Thả đúng vào khung KIRA để lưu" (VI, 985). Cách viết tên app cũng lệch: "KIRA" và "Kira App". Extension không đọc ngôn ngữ của app (không có đường nào để biết). Popup có "KIRA unavailable. Copied" (EN).
Chuỗi từ Rust hiện thẳng trong badge Settings bằng tiếng Anh dù UI là tiếng Việt: "Not detected across N Chromium profile(s)", "Detected in …", "Installed but disabled by Chrome — click Load unpacked again" (có em dash, trái luật copy hiển thị, `lib.rs:3882`).

#### 2.9 Hướng dẫn cài Chrome ẩn và thiếu bước `[Code]`
- Các bước nằm trong `<details>` đóng sẵn (`SettingsCaptureTab.tsx:104`). Người mới thấy huy hiệu "Chưa kiểm tra trạng thái trên máy" hoặc "Không phát hiện" mà không thấy hướng dẫn.
- Bước "Bấm Load unpacked và dán đường dẫn" (`main.tsx:1592`) thiếu Cmd+Shift+G, thiếu "bấm Chọn" và thiếu bước cuối (kiểm huy hiệu extension trên thanh công cụ Chrome, ghim nó).
- Mô tả (`main.tsx:1584`) nói tính năng "kéo ảnh thẳng vào node", nhưng cách dùng chính hiện nay là nút hover, Alt+chuột phải, Alt+Shift+K, Alt+Shift+P; **không có chỗ nào trong app nêu hai phím tắt**. (Cả hai chỉ được nhắc trong chú thích code, `main.tsx:3420`, `4628`.)
- Nút "Sao chép đường dẫn" gọi `sync_chrome_extension_dist_command` trước khi copy, tốt; nhưng nút "Mở thư mục dist đi kèm" (`extensionTarget.chrome.primary`) vẫn có trong bộ chuỗi (`main.tsx:1710`) và `chrome_dist` vẫn có handler (`lib.rs:638`), có thể là đường cũ còn sót. Chưa xác nhận có UI nào dùng nó.

#### 2.10 Khi app tắt: hàng chờ có nhưng người dùng không biết `[Code]`
Đã đọc và xác nhận trong code (không tái hiện): hàng chờ tối đa 50, cũ nhất bị bỏ trước (`background.ts:27`, `:50`), badge số lượng trên icon (`setBadgeText`), alarm lần đầu sau 1 phút rồi mỗi 2 phút, thăm dò `/context` một lần trước khi xả (`flushPendingQueue`), mục bị app từ chối thì bỏ chứ không thử lại mãi. Hàng chờ không phụ thuộc biến module, nên sống qua việc service worker bị giết. Những chỗ còn lạc:
- Toast vẫn nói "Mở Kira App…" (mục 2.5). Người dùng không biết ảnh đã được giữ.
- Chờ đến 1 phút sau khi mở KIRA mới có ảnh; không có nút "Gửi ngay" trong popup, và KIRA không "kéo" khi vừa khởi động `[Suy]`.
- Đường kéo-thả (drop pad) khi app tắt hiện toast rồi đóng, **không giữ gì** (chưa có capture để giữ, `content.ts:530`): hành vi hợp lý nhưng người dùng không phân biệt được với hai đường kia.
- KIRA không tự chạy khi đăng nhập; cả luồng chụp phụ thuộc app đang mở. Wizard nên nói điều này.

### P3

- **`.sha256` chỉ kiểm được từ bên trong thư mục `release/`**: chạy `shasum -a 256 -c release/KIRA-1.2.0-macos-arm64.zip.sha256` từ gốc repo cho "1 listed file could not be read" `[Đo]`. Người dùng giải nén tại chỗ khác thường làm đúng nhưng nên ghi vào HUONG-DAN.
- **Mirror `chrome-dist` chỉ làm mới khi `manifest.json` đổi byte** (`lib.rs:4017` đến `4021`). Sửa JS mà không đổi số phiên bản thì bản mirror không cập nhật `[Code]`.
- **STORE_LISTING.md lệch bản thật**: ghi menu "image or link" (thực tế `image` và `page`, `background.ts:108`, `:113`) và không nêu quyền `alarms` mới thêm (`manifest.json:6`), `commands`, hay nút hover. Cần sửa trước khi nộp Chrome Web Store.
- **Chưa thấy kiểm tra cổng 47653 bị chiếm.** Nếu một tiến trình khác giữ cổng, app không báo gì ở Settings `[Suy]`: cần đọc đoạn `TcpListener::bind` (`lib.rs`, chưa đọc kỹ trong lần này).

---

## 3. Đã kiểm và ổn

| Mục | Cách kiểm |
|---|---|
| Zip 1.2.0 chứa `KIRA.app` 1.2.0, `Install KIRA.command`, `sign-kira.sh`, entitlements, HUONG-DAN | giải nén vào thư mục riêng `[Đo]` |
| `Contents/Resources/extension/dist/manifest.json` là 1.2.0, có `alarms` và `commands` (`save-hovered-image`, `save-page`) | đọc JSON `[Đo]` |
| `Contents/PlugIns/KIRA Safari Extension.appex` có mặt; không có symlink nào trong `Resources/extension` | `find -type l` `[Đo]` |
| `codesign -v --deep --strict` không báo lỗi trên bản trong zip | chạy `[Đo]` |
| Server capture trả lỗi thật: đọc theo `Content-Length` (`lib.rs:4904`), kiểm payload trước khi 200, `Origin` chỉ nhận `chrome-extension://` và `safari-web-extension://`, bắt `data:` | đọc code; có test đơn vị (`origin_is_allowed_*`, `lib.rs:6963`) |
| Pinterest chưa đăng nhập được nhận diện đúng trên DOM thật | Browser pane `[Đo]` |

---

## 4. Danh sách điều onboarding cần kiểm hộ người dùng

Cột "cách kiểm đáng tin" là đề xuất; cột "hiện tại" là hiện trạng ở `d4b7cc0`.

| # | Điều cần kiểm | Cách kiểm đáng tin | Hiện tại |
|---|---|---|---|
| 1 | KIRA đã chạy và cổng 47653 mở | app tự biết | có |
| 2 | Chrome (và profile nào) đã nạp extension | `Secure Preferences`, `location == 4`, `path` thuộc bản KIRA | **sai** (2.1, 2.2) |
| 3 | Extension đang bật, không bị Chrome tắt | `disable_reasons` rỗng | **sai** (2.1) |
| 4 | Extension là bản mới nhất sau khi cập nhật KIRA | so `version` trong entry với bản đóng gói; nhắc "khởi động lại Chrome hoặc bấm Reload" | chưa có (2.2) |
| 5 | Extension **thực sự gọi được app** | `lastExtensionSeenAt` từ `GET /context` hoặc `/ping` | chưa có (2.4) |
| 6 | Developer mode đã bật | `extensions.ui.developer_mode` (có trong `Secure Preferences`, `true` trên máy này `[Đo]`) | chưa kiểm; không cần cho kết quả cuối nhưng cho phép nói đúng bước |
| 7 | Safari: đã đăng ký → đã bật → đã cấp quyền trang web → đã cấp quyền `127.0.0.1` | đăng ký: `pluginkit`; bật + quyền: chỉ biết qua `lastExtensionSeenAt` có origin `safari-web-extension://` | chỉ có bước 1 (2.6) |
| 8 | Phím tắt có bị trình duyệt gán thật không (`Alt+Shift+K`, `Alt+Shift+P`) | `commands` trong entry (`Secure Preferences`); chỉ gán khi không xung đột | chưa kiểm; không hiển thị cho user |
| 9 | Trình duyệt mặc định có phải trình duyệt có extension | `NSWorkspace` tra handler của `https` | chưa; ảnh hưởng nút Pinterest (2.7) |
| 10 | Pinterest: đã đăng nhập trên trình duyệt có extension | nhận từ extension; cần hết hạn và nút làm mới | một phần (2.7) |
| 11 | Chụp thử một ảnh thật | nút "Thử chụp" trong wizard, chờ capture tới | chưa có |
| 12 | Hàng chờ có bao nhiêu mục đang đợi | extension đã có badge; app có thể gọi `GET /context` mà extension kèm số mục chờ | không có phía app |
| 13 | Ngôn ngữ thông báo của extension khớp ngôn ngữ app | app trả `lang` trong `/context`, extension dùng bảng chuỗi 2 ngôn ngữ | chưa (2.8) |

---

## 5. Tồn đọng và điều chưa kiểm

- Chưa nạp extension 1.2.0 vào Chrome để tái hiện 2.3, 2.5, 2.10. Các bước tái hiện viết cho QA. Cản trở trước đó là Chrome của user không nối được; lần này tôi không xin điều khiển nó. Một lựa chọn không cần quyền: Chrome headless với `--load-extension` và một server giả trên cổng 47653, nhưng `docs/design/input-audit/tools/cdp.mjs` chưa nhận tham số này (cần thêm vào file dùng chung nếu làm).
- Chưa kiểm Safari: không đụng extension đang cài, không có quyền điều khiển Safari.
- Chưa kiểm nhánh Pinterest đã đăng nhập và các ngôn ngữ khác.
- Bản cài trong `/Applications` hiện là 1.1.0; chưa có tiến trình KIRA đang chạy nên không gọi được `GET /context`.
- Trạng thái "extension bị Chrome tắt" chưa quan sát được trong `Secure Preferences`.

## 6. Đề xuất theo thứ tự làm

1. **Backend, S đến M:** sửa phát hiện Chrome (2.1, 2.2) và thêm `lastExtensionSeenAt` + `/ping` (2.4). Hai việc này mở khoá cả wizard.
2. **Extension, S:** trả ba kết quả (sent/queued/rejected) về content script, dọn `pendingCapture` cũ, thống nhất ngôn ngữ thông báo (2.5, 2.8).
3. **Backend, S:** sửa `open_extension_install_target` mở Chrome đúng cách và báo lỗi ra UI (2.3).
4. **UI/UX, wizard:** thứ tự Extension trước Pinterest; bước Chrome có Cmd+Shift+G và ghim; Safari có bước quyền trang web; nút "Thử chụp"; nêu hai phím tắt và nút hover; câu nói rõ app phải đang mở (mục 4 là danh sách kiểm).
5. **QA:** tái hiện 2.3, 2.5, 2.6 trên máy sạch (không dùng Safari của user).
