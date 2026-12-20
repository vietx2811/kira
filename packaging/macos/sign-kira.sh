#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
APP_PATH="${1:-"$SCRIPT_DIR/KIRA.app"}"
IDENTITY="${KIRA_SIGN_IDENTITY:--}"
ENTITLEMENTS="$SCRIPT_DIR/KIRA-Safari-Extension.entitlements"
APPEX="$APP_PATH/Contents/PlugIns/KIRA Safari Extension.appex"

fail() {
  printf '\n\033[31mKhông ký được KIRA: %s\033[0m\n' "$*" >&2
  echo "Dừng lại, chưa ký xong. Bản KIRA.app ở trên có thể chạy sai hoặc bị macOS chặn." >&2
  exit 1
}

if [[ ! -d "$APP_PATH" || "$APP_PATH" != *.app ]]; then
  fail "không tìm thấy ứng dụng ở $APP_PATH. Cách dùng: ./sign-kira.sh /đường/dẫn/KIRA.app"
fi

if [[ ! -f "$APP_PATH/Contents/Info.plist" ]]; then
  fail "bundle ứng dụng không hợp lệ ở $APP_PATH (thiếu Contents/Info.plist)."
fi

if [[ ! -d "$APPEX" || ! -f "$ENTITLEMENTS" ]]; then
  fail "thiếu Safari Extension hoặc file entitlements đi kèm trong bộ cài."
fi

# Finder, browsers, and non-system volumes can attach resource-fork/Finder
# metadata that makes codesign reject otherwise valid nested executables.
# Clear those attributes before signing; optionally preserve quarantine only
# for workflows that explicitly need it.
if [[ "${KIRA_KEEP_QUARANTINE:-0}" == "1" ]]; then
  xattr -dr com.apple.FinderInfo "$APP_PATH" 2>/dev/null || true
  xattr -dr com.apple.ResourceFork "$APP_PATH" 2>/dev/null || true
else
  xattr -cr "$APP_PATH" 2>/dev/null || true
fi

VERSION="$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$APP_PATH/Contents/Info.plist" 2>/dev/null || echo "?")"

if [[ "$IDENTITY" == "-" ]]; then
  SIGN_ARGS=(--force --sign -)
  echo "Đang ký ad-hoc KIRA $VERSION cho máy hiện tại…"
else
  SIGN_ARGS=(--force --sign "$IDENTITY" --options runtime --timestamp)
  echo "Đang ký KIRA $VERSION bằng: $IDENTITY"
fi

# Inside-out: every nested Mach-O first, then the extension bundle with its
# sandbox entitlements, then the app itself last so its seal covers the
# signed parts. "find -perm -111" over Contents walks flat into every
# Contents/MacOS executable, which is where Tauri's externalBin sidecars
# (kira-vision-ocr-helper, kira-natural-language-helper,
# kira-foundation-models-helper, kira-codex-helper) and the Safari
# extension's own binary (inside the .appex, also under Contents) all live,
# so this one pass already covers them; nothing nested is skipped.
SIGNED_COUNT=0
while IFS= read -r -d '' executable; do
  if file "$executable" | grep -q "Mach-O"; then
    echo "  ký $(basename "$executable")"
    codesign "${SIGN_ARGS[@]}" "$executable" \
      || fail "ký thất bại ở file thực thi $(basename "$executable")."
    SIGNED_COUNT=$((SIGNED_COUNT + 1))
  fi
done < <(find "$APP_PATH/Contents" -type f -perm -111 -print0)

[[ "$SIGNED_COUNT" -gt 0 ]] \
  || fail "không tìm thấy file thực thi nào bên trong $APP_PATH/Contents để ký. Bộ cài có thể bị thiếu."

codesign "${SIGN_ARGS[@]}" --entitlements "$ENTITLEMENTS" "$APPEX" \
  || fail "ký Safari Extension (appex) thất bại."
codesign "${SIGN_ARGS[@]}" "$APP_PATH" \
  || fail "ký ứng dụng KIRA thất bại."
codesign --verify --deep --strict --verbose=2 "$APP_PATH" \
  || fail "xác minh chữ ký sau khi ký thất bại. Đừng dùng bản KIRA.app này."

echo
echo "Đã ký và xác minh thành công:"
echo "$APP_PATH"

if [[ "$IDENTITY" == "-" ]]; then
  echo "Chữ ký ad-hoc chỉ dành cho sử dụng trên máy này; không thay thế notarization."
else
  echo "Có thể tiếp tục notarize bằng notarytool nếu muốn phân phối rộng rãi."
fi
