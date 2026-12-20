# Audit tổng thể sản phẩm KIRA: luồng lõi, i18n, hiệu năng, hứa hẹn tài liệu, nợ kỹ thuật

**Câu hỏi:** User hỏi "xem xem app đang còn có vấn đề gì có thể cải thiện". Orchestrator giao audit các luồng lõi (project, canvas, library/Explore/side-peek, Slides và xuất file, Settings, vi/en, empty state và lỗi, hiệu năng board lớn), đối chiếu `PRODUCT.md`/`DESIGN.md`, và rà nợ kỹ thuật. **Không** gồm AI và extension (hai thread khác lo).

**Người yêu cầu:** Orchestrator (giao 2026-12-21).

**Commit đã kiểm chứng:** `d4b7cc0` (nhánh `research/audit-2026-12-21`, tạo từ `main`) cho mọi mục `[Code]` và `[Đo]`.

**Kết luận ngắn:**
1. **Không tìm thấy P0** trong phạm vi này: không crash, không mất dữ liệu, không lỗi console nào tái hiện được. `tsc -b` sạch, 229 test TypeScript xanh, app đứng vững khi nạp board 400 ảnh.
2. **Rủi ro lớn nhất là cấu trúc, không phải tính năng**: `main.tsx` 21,740 dòng với hai hàm (`FileWorkspace` 5,977 dòng, `GraphCanvas` 4,238 dòng) chiếm gần một nửa file; **không có script `test`/`lint`, không có CI**, và mọi test frontend chỉ phủ logic thuần trong `kira/` (0 test cho component).
3. **Khoảng trống chức năng lõi rõ nhất**: canvas không có chọn bằng khung (marquee) và không có Chọn tất cả (Cmd+A); kéo trên vùng trống không làm gì. Với board 100+ node đây là việc phải làm từng cú bấm.
4. **Chưa dịch hết**: vi đã phủ gần hết chrome (Settings, side-peek, Library, empty state), còn sót ở **nội dung tự sinh** (deck, outline, "Untitled idea", `lang="en"` khi xuất HTML) và vài `aria-label`.
5. **Tài liệu nói dối hai chỗ**: `PRODUCT.md` vẫn ghi "không có Inspector sidebar" (đã có side-peek) và `DESIGN.md §2.2` hứa Cmd+K, coach marks, template gallery (cả ba đều chưa có, grep 0 kết quả).

**Cách đọc nhãn bằng chứng:** `[Code]` xác minh trong repo kèm `file:dòng`. `[Đo]` tôi tự đo trong Browser pane hoặc Chrome headless ở phiên này, bản **dev** của vite trên `d4b7cc0`. `[Ảnh]` ảnh JPEG chụp bằng Chrome headless, cùng thư mục `audit-2026-12-21/` cạnh báo cáo này. `[Suy luận]` là phán đoán của tôi.

**Ảnh (viewport 1440x900, vi):** [01 welcome](audit-2026-12-21/01-welcome-vi.jpg) · [02 tab Liên kết](audit-2026-12-21/02-library-links-bare.jpg) · [03 file mới rỗng](audit-2026-12-21/03-new-file-empty-state.jpg) · [04 side-peek và khay Khám phá](audit-2026-12-21/04-sidepeek-explore-tray.jpg) · [05 Slides](audit-2026-12-21/05-slides-vi.jpg) · [06 Dàn ý](audit-2026-12-21/06-outline-vi.jpg) · [07 sắp xếp grid 120 ảnh](audit-2026-12-21/07-grid-organize-120.jpg)

---

## 0. Phương pháp và những gì tôi không kiểm được

- Chạy `npx vite --port 5391` từ worktree rồi thao tác trong Browser pane (viewport 1440x900) và Chrome headless qua `docs/design/input-audit/tools/cdp.mjs` để chụp ảnh. Cả hai đều xác nhận `document.visibilityState === 'visible'`.
- Đổi ngôn ngữ bằng `localStorage['kira:lang'] = 'vi'` rồi quét mọi chuỗi hiển thị (text, `aria-label`, `title`, `placeholder`) không có dấu tiếng Việt.
- **Không kiểm được trong browser preview** (không có Tauri runtime): hộp thoại mở/lưu file native, nhập thư mục, nhập Eagle, chụp màn hình, lưu `.kira` thật, `open_external_url`. Các luồng này chỉ đọc code.
- **Số đo hiệu năng là của bản dev**: `window.__kiraDev` bị loại khỏi bản production (tôi đã thử trên bản build, `typeof window.__kiraDev === "undefined"`, điều này tốt), nên không đo được `loadFixture` trên bản prod. Cần đo lại trong app native trước khi quyết định tối ưu (xem §7).
- Khi thử menu xuất Slides trong Browser pane tôi đã kích hoạt 3 lần tải xuống (pptx, html, html-để-in-PDF) của file do chính app sinh. Không có file nào được mở hay chạy.

## 1. Bảng phát hiện

| ID | Mức | Vùng | Phát hiện | Bằng chứng |
|---|---|---|---|---|
| T1 | P1 | Kỹ thuật | `main.tsx` 21,740 dòng; 2 hàm chiếm 10,215 dòng | §6.1 |
| T2 | P1 | Kỹ thuật | Không có script `test`/`lint`, không CI; test chỉ chạy tay | §6.2 |
| C1 | P1 | Canvas | Không có chọn bằng khung, không có Cmd+A; kéo vùng trống không làm gì | §2.1 |
| E1 | P2 | Explore | Khay ảnh chờ duyệt nằm dưới màn hình, chip neo không báo số ảnh đang chờ | §3.1, `[Ảnh] 04` |
| L1 | P2 | Library | Tab Liên kết chỉ hiện tên quan hệ, hai đầu node chỉ hiện khi hover | §3.2, `[Ảnh] 02` |
| S1 | P2 | Layout | Mở Library và side-peek cùng lúc chỉ còn 688/1440 px cho canvas; node dưới panel không bấm tới được | §3.3 |
| X1 | P2 | Xuất file | Mục "PDF" thực ra lưu file HTML rồi dặn user tự in ra PDF | §4 |
| I1 | P2 | i18n | Nội dung tự sinh còn tiếng Anh ở chế độ vi (deck, outline, "Untitled idea", `lang="en"` khi xuất) | §5 |
| I2 | P2 | i18n | Tên mặc định "Untitled"/"Untitled 2" cứng trong code, tab và tên file đều tiếng Anh | §5 |
| H1 | P2 | Hiệu năng | Nạp 120 ảnh chặn luồng chính 1.2 s, 400 ảnh 2.4 s (bản dev) | §7 |
| O1 | P2 | Canvas | Chế độ sắp xếp `grid` báo 1,485 chồng lấn, `cluster` 41; 4 chế độ khác cho kết quả giống hệt `flow` | §2.2 |
| D1 | P2 | Tài liệu | `PRODUCT.md` và `DESIGN.md` lệch với app | §8 |
| D2 | P2 | Sản phẩm | `DESIGN.md §2.2` hứa Cmd+K, coach marks, template gallery: chưa có | §8 |
| T3 | P2 | Kỹ thuật | `lib.rs` 8,588 dòng, 339 hàm, 225 `unwrap`/`expect` | §6.3 |
| I3 | P3 | i18n | `aria-label` tiếng Anh cứng ở 7 chỗ (kit và file workspace) | §5 |
| I4 | P3 | i18n | Tên quan hệ hiện thô (`supports`, `example`) trong Library, nội dung welcome project bằng tiếng Anh | §5 |
| X2 | P3 | Trạng thái | Dòng trạng thái "Đã tải slide" còn nguyên qua nhiều thao tác không liên quan | §4 |
| A1 | P3 | Layout | Chip "Đang gắn vào" đè lên chú thích của node ở giữa đáy | `[Ảnh] 04` |
| B1 | P3 | Build | Chunk chính 2.31 MB (715 kB gzip), cảnh báo vite >500 kB | §7 |
| U1 | P3 | Kit | Ba họ icon cùng tồn tại (Lucide 15 file, Untitled UI 17 file, Phosphor 1 import) | §6.4 |
| W1 | P3 | Sản phẩm | Board mẫu đầu tiên có tên "Untitled", không phân biệt được với file của user | §2.3 |

Ghi chú: một phát hiện nháp của tôi ("tab Liên kết không dùng được") **đã bị bác** khi kiểm lại: hai đầu node nằm trong DOM nhưng ẩn có chủ đích bằng CSS, hiện khi hover hoặc chọn (`styles.css:2073-2083`, kèm comment giải thích). Hạ xuống L1/P2 vì danh sách tĩnh toàn dòng giống nhau.

## 2. Canvas và project

### 2.1 C1: không có chọn bằng khung và Chọn tất cả (P1)

- `[Đo]` Kéo chuột từ (560,150) tới (1010,640) trên vùng trống: không có hộp chọn, không có node nào được chọn, `transform` của `.graph-viewport` giữ nguyên `translate(0px, 0px) scale(1)` (cũng không pan). `Cmd+A` cũng không chọn gì.
- `[Code]` Danh sách phím tắt hiển thị chỉ có L, G, Shift A, Cmd D, Cmd +/-/0 (`main.tsx:14023-14031`). Multi-select chỉ đi qua shift/cmd/ctrl-click (`main.tsx:11045`, `:11081`). Grep `marquee|selectionBox|lasso|rubber|selectAll` không trả về hit nào ngoài `Shift+A` = sắp xếp (`:10658`).
- `[Suy luận]` Với board 100+ node, các thao tác hàng loạt (nhóm vào Frame, nối, xoá, hỏi Kira về lựa chọn, `main.tsx:1170-1175`) phải chọn từng node. Đây là khoảng trống lớn nhất của luồng "thao tác canvas". Chưa kiểm trong app native: có thể WKWebView xử lý pointer khác Chrome, nhưng code không có đường chọn khung nào.

### 2.2 O1: chế độ sắp xếp

- `[Đo]` Board 126 node/90 liên kết (`loadFixture(120)`), `verifyLayout()` sau mỗi chế độ hợp lệ (`GraphOrganizeMode`, `main.tsx:759`):

| Chế độ | Chồng lấn | Giao cắt liên kết | Qua kiểm |
|---|---|---|---|
| mindmap, flow, timeline, palette, importance | 0 | 0 | có |
| cluster | 41 | 0 | không |
| grid | 1,485 | 1,324 | không |

- `[Đo]` Cả 5 chế độ "có kiểm" cho **toạ độ màn hình giống hệt nhau** trên toàn bộ 126 node (chuỗi `id:left,top` bằng nhau với `flow`). Mã có logic riêng cho `timeline` (hướng, `main.tsx:19357`), `importance`, `palette` (thứ tự, `:19466-19472`), nên có thể do fixture (ít liên kết, thứ tự sinh cố định) làm chúng trùng nhau chứ chưa chắc là lỗi.
- `[Ảnh] 07` Chế độ `grid` nhìn bằng mắt **không** có node chồng nhau; 1,485 "chồng lấn" nhiều khả năng là hàm kiểm đếm cả thứ khác (frame, ghi chú). Không kết luận được lỗi thật hay lỗi phép đo. Điều chắc chắn: `grid` để nguyên 90 liên kết cắt ngang nhau (đúng với bố cục bảng liên hệ, nhưng nhìn rối).
- `[Code]` `kira/canvas/autoLayout.test.ts` có test cho đường ELK; không có test nào gọi `verifyGraphLayout` cho `grid`/`cluster`.

### 2.3 Tạo và mở project

- `[Đo]` Onboarding đúng nguyên tắc (một thẻ, hai dòng trạng thái AI và Browser capture, một nút), không có wizard nhiều bước. `[Ảnh]` xem 01 cho màn sau onboarding.
- `[Ảnh] 03` Empty state của file mới ("Bảng mới": mô tả để Kira dựng bản nháp, hoặc "Bắt đầu với bảng trắng") rõ và đúng ngôn ngữ. Không có đường tắt tới nhập thư mục hay thả ảnh ngay trên canvas (chỉ có nút "Nhập hình ảnh" ở Library).
- `[Đo]` W1: board mẫu mở lần đầu có `project.title = "Untitled"` (lưu trong `localStorage['kira.project.v2']`), tab là "Untitled", nên không phân biệt được với file của user; nội dung mẫu bằng tiếng Anh dù đang ở vi.
- `[Đo]` Tạo file mới đặt tên "Untitled 2" bằng tiếng Anh (`createUntitledFile`, `main.tsx:9120`, `:9113`).

## 3. Library, Explore, side-peek

### 3.1 E1: khay Explore khó thấy (P2)

- `[Đo]` Chọn node, bấm "Tìm ảnh tương tự trên Pinterest", rồi 3 lần `simulateCapture`: khay hoạt động đúng (3 ảnh chờ, nút Giữ, Bỏ, Giữ tất cả), neo hiện chip "Đang gắn vào: soft shadow shelves", không có lỗi console.
- `[Ảnh] 04` Ở viewport 900 px cao, khu "Khám phá" bắt đầu sát đáy side-peek (tiêu đề ở y=812/894, nội dung cuộn 1,063 px so với khung 846 px). Hai ảnh đầu của khay phải cuộn mới thấy.
- `[Code]` Chip neo (`main.tsx:7676-7684`) chỉ hiện nhãn "Đang gắn vào", **không hiện số ảnh đang chờ** nên user lưu ảnh từ trình duyệt không có tín hiệu nào trên canvas rằng ảnh đã vào khay.
- `[Ảnh] 04` Chip "Đang gắn vào..." nằm đè lên chú thích node "instrument detail" (A1).

### 3.2 L1: tab Liên kết

- `[Ảnh] 02` Năm dòng, mỗi dòng chỉ "supports"/"example", không có hai đầu. `[Code]` hai đầu nằm trong thẻ `<small>` ẩn bằng `display: none` và chỉ hiện khi hover hoặc chọn (`styles.css:2073-2083`). Đây là quyết định có chủ đích (không giữ chỗ hai dòng cho mỗi hàng), nhưng danh sách tĩnh trông như 5 hàng trùng nhau.
- `[Đo]` Tiếng Việt: tên quan hệ ("supports", "example") hiện **thô bằng tiếng Anh** (I4).

### 3.3 S1: Library cộng side-peek

- `[Đo]` Library 320 px cộng side-peek 340 px trên viewport 1440 px còn đúng **688 px canvas** (48%). Node nằm dưới side-peek không bấm tới được (lần shift-click vào "blue archival wall" của tôi trượt vì panel che). `[Suy luận]` Mở side-peek không dịch canvas hay tự thu Library, user phải tự pan.
- Mặt tích cực: side-peek đã dịch gần hết sang vi (chỉ còn nhãn "local" của thẻ gợi ý và các thẻ do máy sinh).

## 4. Slides và xuất file

- `[Đo]` Deck tự dựng từ board mẫu: 5 slide (cover, 3 focus, moodboard), có ghi chú diễn giả, ước tính "3 minutes". Trình chiếu, Dàn ý, 3D mở bình thường, không lỗi console. `[Ảnh] 05, 06`.
- `[Đo]` Menu "Xuất slide" có 5 mục: PowerPoint (.pptx), PDF, HTML, Google Slides, Canva. Ba mục đầu chạy trong browser (tải file) và báo "Đã tải PowerPoint", "Đã tải slide".
- X1: mục **PDF** thực chất lưu HTML và hiện "Đã lưu HTML. Mở file và in ra PDF." `[Đo]`. Nhãn hứa PDF nhưng không giao PDF. Đổi nhãn thành "In / PDF qua HTML" hoặc tạo PDF thật (`PRODUCT.md:22` chỉ nói HTML và PPTX).
- X2: dòng trạng thái ở thanh Library giữ "Đã tải slide" qua nhiều thao tác sau đó (đọc lại ở nhiều lần quét `[role=status]`), không tự tắt.
- `[Đo]` HTML xuất ra có `<html lang="en">` dù UI đang là vi (I1).

## 5. i18n: chỗ còn sót khi chuyển sang vi

Bảng đã dịch tốt: toolbar, rail, Library, Settings (Chung/AI/Nâng cao), side-peek, empty state, menu Slides, lỗi/trạng thái (chỉ còn một literal `setLibraryStatus('Ready')`, `main.tsx:3267`). Kho khoá hiện có 863 khoá, 630 chỗ gọi `t(`; attribute `aria-label`/`title`/`placeholder` dạng literal: 1 chỗ.

**Còn tiếng Anh (P2, nhìn thấy được):**
- Tiêu đề mặc định "Untitled", "Untitled 2", "Untitled idea": `main.tsx:3014`, `:3497`, `:9103-9120`; node ý tưởng mới tạo trong vi hiện "Untitled idea" `[Đo]`.
- Deck tự sinh: "KIRA Direction Deck", "Moodboard", "3 directions · 6 references", "A working deck from 3 directions, 1 strong thread, 6 visual references." `[Đo]`.
- Outline tự sinh: đoạn "Current references indicate: supports, example." nối sau mô tả ý tưởng `[Đo]`.
- HTML xuất ra `lang="en"`.
- Nội dung welcome project, tên quan hệ thô trong Library (I4).

**Còn tiếng Anh (P3, `aria-label` cho trình đọc màn hình):** `Close ${file.title}` (`main.tsx:9509`), `Remove ${attachment.name}` (`:12359`), "View" (`WorkspaceChrome.tsx:108`, hiện cả khi vi), "Open menu" (`dropdown.tsx:168`), "Remove this tag" (`tag-close-x.tsx:21`), "Search" (`multi-select.tsx:267`), "Insert block" (`SlashMenuExtension.tsx:95`). Ngoài ra Settings còn "Provider 0/9", "Model", "Toggle password visibility" và chú thích 3D "Left-click: rotate, ..." (chuỗi của thư viện).

## 6. Nợ kỹ thuật

### 6.1 T1: `main.tsx` (P1)

- `[Code]` 21,740 dòng, 401 khai báo cấp cao, 71 `useState`. Hai hàm lớn nhất: `FileWorkspace` 5,977 dòng và `GraphCanvas` 4,238 dòng (cộng 10,215, 47% file); kế tiếp `createCanvasHistoryStore` 968, `App` 450, `SlideshowView` 371.
- `[Code]` `styles.css` 9,013 dòng, `lib.rs` 8,588 dòng: hai "file nóng" khác trong `CLAUDE.md`.
- `[Suy luận]` Hệ quả thực tế đã thấy ngay trong audit: tôi phải grep theo tên hàm mới đọc nổi; agent Haiku bị cấm đọc file (context 200K); mỗi sửa đổi cần claim file nóng.
- Hướng tách ít rủi ro nhất: những khối đã có ranh giới rõ, ví dụ `SlideshowView`, `Graph3DView`, `NodeRichEditor`, `DockSelect` (đều là hàm độc lập 190-370 dòng), rồi side-peek và Library. Logic thuần đã đi theo hướng này ở `kira/` (tốt).

### 6.2 T2: không có test script và CI (P1)

- `[Code]` `package.json` gốc và `apps/desktop/package.json` không có script `test`, `lint`, `typecheck`; `tsc -b` chỉ chạy trong `build`. Không có thư mục `.github`. Lệnh `bun test apps/desktop/src/kira` chỉ được nhắc ở `kira/README.md:4,45`.
- `[Đo]` Trên `d4b7cc0`, `bun test src/kira`: **229 pass, 0 fail, 20 file** (lần chạy đầu báo 1 fail vì worktree thiếu `node_modules`, `elkjs` không tìm thấy; sau khi symlink thì xanh. Đây là lỗi môi trường của tôi, không phải lỗi repo). `npx tsc -b --noEmit` sạch.
- `[Code]` Rust: 91 `#[test]` trong `lib.rs`. `apps/codex-helper/test/` có 7 file. `apps/extension` không có test.
- Vùng không có test nào: toàn bộ component trong `main.tsx`, side-peek, Library, Slides, nhập/xuất, undo/redo store (`createCanvasHistoryStore`, 968 dòng).
- Kết quả đối chứng cho "0 TODO": grep `TODO|FIXME|HACK|XXX` trên 3 thư mục nguồn cho 0 hit; chuỗi đối chứng có thật (`research 2026-11-09`) cho 9 hit trong cùng thư mục, nên phép grep đọc được dữ liệu. Quyết định kỹ thuật nằm trong comment dài thay vì TODO.

### 6.3 T3: `lib.rs`

- `[Code]` Một file 8,588 dòng, 339 hàm, 225 `.unwrap()`/`.expect(`. `[Suy luận]` Chưa phân loại: một phần là test, một phần là `Mutex::lock().unwrap()` (panic nếu bị poisoned). Nên rà các lệnh Tauri gọi từ UI trước.
- `[Code]` `main.tsx` có 12 chỗ `catch {}`/`.catch(() => undefined)` nuốt lỗi (P3).

### 6.4 U1: ba họ icon

`[Code]` `lucide-react` 15 file, `@untitledui/icons` 17 file, `@phosphor-icons/react` còn 1 import. `DESIGN.md §2.4` chốt: icon rail vẽ riêng, glyph UI là Lucide. Phosphor chỉ còn 1 chỗ nên gỡ dễ.

## 7. Hiệu năng board lớn `[Đo]` (bản dev, Browser pane, 1440x900)

| Fixture | Chặn luồng chính khi nạp | Số long task | DOM | `<img>` | Node trong `.graph-viewport` |
|---|---|---|---|---|---|
| 120 | 1,243 ms | 1 (1,221 ms) | 3,529 | 139 | 126 |
| 400 | 2,416 ms | 1 (2,357 ms) | 7,633 | 311 | 300 |

- Zoom 30 sự kiện wheel: mỗi sự kiện 0.1-0.3 ms đồng bộ, không long task (mượt). Pan 30 sự kiện ở 400 ref: một long task 268 ms.
- Có cắt node ngoài khung nhìn: board 400 chỉ dựng 300 node và 311 ảnh. Nhưng cắt chỉ bớt ~25%, và DOM vẫn 7.6K phần tử.
- **Điều kiện đọc đúng số này:** bản dev (React dev, không minify), pane không phải app native, fixture là ảnh placeholder tự sinh. `loadFixture` đồng bộ nên con số mô tả "nạp cả board một lần", không phải "mở một project lớn đã lưu". Chưa đo trên bản prod hay app native vì `__kiraDev` bị loại khỏi bản build. Đề xuất: đo trong app native bằng một project thật 400 ảnh trước khi tối ưu.
- Build production: chunk chính `index` 2,310 kB (715 kB gzip), `elk.bundled` 1,440 kB, `3d-force-graph` 757 kB, `three` 734 kB, `mermaid.core` 689 kB; vite cảnh báo >500 kB. Các chunk nặng đã tách riêng, ứng dụng desktop tải từ đĩa nên P3.

## 8. Đối chiếu `PRODUCT.md` và `DESIGN.md`

| Điều tài liệu nói | Thực tế | Mức |
|---|---|---|
| `PRODUCT.md:19`: "There is no persistent Inspector sidebar; editing is always anchored to the node itself." | Có side-peek cố định bên phải (`.node-details-sidepeek`, `main.tsx:951` ghi chú "node-details-popover moved into a fixed side-peek") | D1, sửa tài liệu |
| `PRODUCT.md:22`: Slides "export to HTML or PPTX" | Menu có thêm PDF (thực là HTML để in), Google Slides, Canva | D1 |
| `DESIGN.md §2.2`: Command palette Cmd+K | **Chưa có.** Grep `command palette|CommandPalette` 0 hit; `Cmd+Alt+K` chỉ mở hội thoại Kira (`main.tsx:9442`) | D2 |
| `DESIGN.md §2.2`: coach marks 3-4 bước lần đầu tạo node | **Chưa có.** Grep `coach mark|spotlight` 0 hit | D2 |
| `DESIGN.md §2.2`: template/preset gallery | **Chưa có.** Grep 0 hit. Empty state cho "Tạo nháp bằng AI" hoặc bảng trắng, nhưng không có mẫu dựng sẵn (nếu AI chưa kết nối thì chỉ còn bảng trắng) | D2 |
| `DESIGN.md §2.2`: "default node ships with a few properties set" | Có: node mới và board mẫu có thẻ, màu, ghi chú | đạt |
| `DESIGN.md §2.4`: "Ink & Paper", hai họ icon, tuỳ chọn rail đơn sắc | Có tuỳ chọn "Rail icons" trong Settings; ba họ icon còn tồn tại (U1) | một phần |
| `PRODUCT.md`: onboarding một thẻ, không wizard | Đúng | đạt |
| `PRODUCT.md:60`: UI ẩn mặc định phải báo hiệu là có tồn tại (hover, "+", command palette, coach marks) | Có hover toolbar, nút "+", mục `Shortcuts` gập mở (`main.tsx:14023`); thiếu command palette và coach marks | một phần |

`[Code]` Các chỉ số kiểm bằng `/usr/bin/grep -ciE` trên `main.tsx` và `styles.css`; phép kiểm có đối chứng ("pinned" cho 42 hit, "rotation" cho 3, "prefers-reduced-motion" cho 8 trong `styles.css`, nên grep đọc được dữ liệu thật).

## 9. Top 10 việc nên làm

| # | Việc | Mức | Cỡ | Vì sao |
|---|---|---|---|---|
| 1 | Chọn bằng khung (kéo vùng trống) và Cmd+A, ghi vào bảng phím tắt | P1 | M | Khoảng trống lớn nhất ở luồng canvas (C1) |
| 2 | Thêm script `test`, `typecheck` ở `package.json` gốc, và một workflow CI chạy `tsc -b`, `bun test`, `cargo test` | P1 | S | Hiện chỉ build mới chạy `tsc`; 229+91 test không tự chạy (T2) |
| 3 | Bắt đầu tách `main.tsx` theo từng view: `SlideshowView`, `Graph3DView`, side-peek, Library; mỗi PR một khối | P1 | L, tăng dần | `FileWorkspace` + `GraphCanvas` = 47% file (T1) |
| 4 | Việt hoá nội dung tự sinh và tên mặc định: truyền `lang` vào bộ sinh deck/outline, dùng khoá cho "Untitled/Untitled idea", `lang` đúng khi xuất HTML | P2 | M | Người dùng vi thấy tiếng Anh ngay sau thao tác đầu (I1, I2) |
| 5 | Đưa số ảnh chờ duyệt lên chip neo ("Đang gắn vào X, 3 ảnh") và cuộn khay Khám phá vào khung khi có ảnh mới | P2 | S | Capture rơi vào khay mà canvas không báo (E1) |
| 6 | Đổi nhãn "PDF" thành đúng bản chất hoặc xuất PDF thật; tự tắt dòng trạng thái | P2 | S | Nhãn nói dối (X1, X2) |
| 7 | Sửa `PRODUCT.md` (side-peek, các mục xuất) và quyết định số phận Cmd+K, coach marks, template gallery: làm hoặc gỡ lời hứa khỏi `DESIGN.md` | P2 | S tài liệu, M tính năng | Tài liệu lệch thực tế (D1, D2) |
| 8 | Khi mở side-peek, tự dịch/thu canvas hoặc gập Library; để node dưới panel không bị che | P2 | M | Còn 48% canvas, node bấm không tới (S1) |
| 9 | Đo hiệu năng trong app native với project thật 400 ảnh; nếu nạp vẫn >1 s thì chia nhỏ việc nạp ảnh theo lô | P2 | M | Mới có số của bản dev (H1) |
| 10 | Kiểm `grid`/`cluster` bằng test cho `verifyGraphLayout` và hiện tên hai đầu liên kết ngay trong danh sách Liên kết | P2 | S | 1,485/41 "chồng lấn" chưa phân xử được; danh sách liên kết trông trùng lặp (O1, L1) |

## 10. Giới hạn

- Không kiểm các luồng cần native (§0). Mọi kết luận về nhập thư mục, nhập Eagle, chụp màn hình, lưu/mở `.kira`, đường `open_external_url` đều chưa có bằng chứng chạy.
- Hiệu năng chỉ đo trên bản dev trong Browser pane (§7); chưa có số của app native.
- Chưa kiểm light mode, chế độ tương phản, `prefers-reduced-motion`, bàn phím thuần (Tab) toàn app. Chưa chạy `scripts/graphify-lite.mjs --strict` (không sửa code nên không cần cho nhánh này).
- C1 dựa trên một lần kéo duy nhất và đọc code; một gesture riêng (vd giữ Space để pan, giữ Shift để chọn khung) nếu có sẽ không nằm trong danh sách phím tắt hiển thị, nhưng grep không tìm thấy.
- O1: chưa xác định hàm `verifyGraphLayout` đếm chồng lấn thế nào; đừng coi "1,485" là lỗi bố cục khi chưa đọc hàm đó.
- Phần i18n quét chuỗi **đang hiển thị** ở các màn đã mở; các hộp thoại ít gặp (lỗi nhập, xung đột phiên bản, đổi tên) chưa được kích hoạt.

## 11. Đề xuất

1. Giao #1 (chọn bằng khung) và #5 (chip neo có số ảnh) cho Worker: cả hai nhỏ, tác động trực tiếp, nhưng đều chạm `main.tsx`/`styles.css` nên cần claim vùng.
2. Giao #2 (script + CI) cho một thread riêng không đụng file nóng; làm trước, vì mọi việc còn lại đều hưởng lợi từ việc test tự chạy.
3. #3 nên là một chuỗi PR nhỏ do Orchestrator xếp lịch cùng với các việc UI khác để khỏi tranh chấp file nóng, không phải một "cuộc đại tu".
4. Hỏi user hai quyết định sản phẩm: (a) có làm Cmd+K và coach marks không, hay bỏ khỏi `DESIGN.md`; (b) "PDF" nên là xuất thật hay đổi nhãn.
5. Giao QA một lượt kiểm trong app native cho các luồng §0 chưa kiểm và đo hiệu năng thật (#9).
