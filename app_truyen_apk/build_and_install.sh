#!/bin/bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SDK_DIR="/home/kvan185/KhanhVan/CongCu_Android_SDK"
BUILD_TOOLS="$SDK_DIR/build_env/android-14"
ANDROID_JAR="$SDK_DIR/build_env/android.jar"
ADB="$SDK_DIR/platform-tools/adb"
KEYSTORE="$SDK_DIR/build_scripts_and_apks/debug.keystore"

if [ ! -f "$KEYSTORE" ]; then
    KEYSTORE="/home/kvan185/.gemini/antigravity/scratch/debug.keystore"
fi

echo "=========================================================="
echo "🚀 BIÊN DỊCH & NẠP APP TRUYỆN CHO SAMSUNG GALAXY J2 PRIME"
echo "=========================================================="

# 1. Dọn dẹp thư mục build
rm -rf "$DIR/bin" "$DIR/gen"
mkdir -p "$DIR/bin/classes" "$DIR/gen"

# 2. Biên dịch tài nguyên res với aapt2
echo "[1/7] Biên dịch tài nguyên với aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$DIR/res" -o "$DIR/bin/res.zip"

# 3. Liên kết tài nguyên và tạo R.java
echo "[2/7] Liên kết tài nguyên và tạo R.java..."
"$BUILD_TOOLS/aapt2" link -o "$DIR/bin/app_base.apk" \
    -I "$ANDROID_JAR" \
    --manifest "$DIR/AndroidManifest.xml" \
    --java "$DIR/gen" \
    --auto-add-overlay \
    "$DIR/bin/res.zip"

# 4. Biên dịch mã nguồn Java với javac
echo "[3/7] Biên dịch Java với javac..."
javac -encoding UTF-8 -source 8 -target 8 \
    -cp "$ANDROID_JAR:$DIR/gen" \
    -d "$DIR/bin/classes" \
    "$DIR/src/vn/truyen/j2/"*.java "$DIR/gen/vn/truyen/j2/R.java"

# 5. Làm sạch MethodParameters để tương thích d8
echo "[4/7] Chuẩn hóa bytecode tương thích D8..."
python3 "$DIR/tools/clean_classes.py" "$DIR/bin/classes"

# 6. Chuyển đổi mã máy sang classes.dex với d8
echo "[5/7] Đóng gói DEX với d8..."
"$BUILD_TOOLS/d8" "$DIR/bin/classes/vn/truyen/j2/"*.class \
    --lib "$ANDROID_JAR" \
    --min-api 23 \
    --output "$DIR/bin"

# 7. Nhồi classes.dex vào file APK
echo "[6/7] Đóng gói classes.dex vào APK..."
cd "$DIR/bin"
zip -u "app_base.apk" "classes.dex"
cd "$DIR"

# 8. Căn chỉnh bộ nhớ 4-byte (zipalign)
echo "[7/7] Zipalign và ký chữ ký APK..."
"$BUILD_TOOLS/zipalign" -v -f -p 4 "$DIR/bin/app_base.apk" "$DIR/bin/TruyenOffline.apk"

# 9. Ký APK bằng apksigner
if [ ! -f "$KEYSTORE" ]; then
    keytool -genkeypair -keystore "$KEYSTORE" -storepass android -alias androiddebugkey -keypass android -dname "CN=Debug,O=Android,C=US" -validity 10000
fi

"$BUILD_TOOLS/apksigner" sign --ks "$KEYSTORE" --ks-pass pass:android --key-pass pass:android "$DIR/bin/TruyenOffline.apk"

APK_SIZE=$(stat -c%s "$DIR/bin/TruyenOffline.apk")
echo ""
echo "=========================================================="
echo "✅ BIÊN DỊCH HOÀN TẤT!"
echo "📦 File APK: $DIR/bin/TruyenOffline.apk"
echo "⚖️  Dung lượng APK: $((APK_SIZE / 1024)) KB (Siêu nhẹ cho J2 Prime)"
echo "=========================================================="

# 10. Nạp vào Samsung Galaxy J2 Prime qua ADB
echo ""
echo "🔍 Kiểm tra kết nối thiết bị qua ADB..."
DEVICE_COUNT=$("$ADB" devices | grep -v "List" | grep "device" | wc -l)

if [ "$DEVICE_COUNT" -gt 0 ]; then
    echo "📱 Đã phát hiện thiết bị J2 Prime! Bắt đầu truyền dữ liệu..."

    # Tinh chỉnh độ nhạy thao tác chạm và lướt của Samsung J2 Prime: Zero Animation 0.0 (Tức thì 0ms)
    echo "⚡ Tinh chỉnh hệ thống: Tắt 100% animation, phản hồi tức thì 0ms (Zero Lag)..."
    "$ADB" shell settings put global window_animation_scale 0.0
    "$ADB" shell settings put global transition_animation_scale 0.0
    "$ADB" shell settings put global animator_duration_scale 0.0

    # Tạo thư mục truyện trên điện thoại
    "$ADB" shell mkdir -p /sdcard/TruyenOffline

    # Cài đặt file APK
    echo "📲 Đang cài đặt TruyenOffline.apk vào điện thoại..."
    "$ADB" install -r "$DIR/bin/TruyenOffline.apk"

    # Cấp trước quyền bộ nhớ để trải nghiệm mượt mà không bị hỏi
    "$ADB" shell pm grant vn.truyen.j2 android.permission.READ_EXTERNAL_STORAGE 2>/dev/null || true
    "$ADB" shell pm grant vn.truyen.j2 android.permission.WRITE_EXTERNAL_STORAGE 2>/dev/null || true
    "$ADB" shell pm grant vn.truyen.j2 android.permission.WRITE_SECURE_SETTINGS 2>/dev/null || true

    # Kích hoạt KeyAccessibilityService để bắt 2 phím ngang HOME (Recent Apps: Khóa, Back: Nghe)
    echo "⚡ Kích hoạt Service trợ năng bắt 2 phím ngang HOME..."
    ACC_SVC="vn.truyen.j2/vn.truyen.j2.KeyAccessibilityService"
    CURRENT_SERVICES=$("$ADB" shell settings get secure enabled_accessibility_services | tr -d '\r\n')
    if [ "$CURRENT_SERVICES" = "null" ] || [ -z "$CURRENT_SERVICES" ]; then
        "$ADB" shell settings put secure enabled_accessibility_services "$ACC_SVC"
    elif [[ "$CURRENT_SERVICES" != *"$ACC_SVC"* ]]; then
        "$ADB" shell settings put secure enabled_accessibility_services "$CURRENT_SERVICES:$ACC_SVC"
    fi
    "$ADB" shell settings put secure accessibility_enabled 1

    # Khởi chạy ứng dụng
    echo "🚀 Đang khởi động app Truyện Offline trên màn hình điện thoại..."
    "$ADB" shell am start -n vn.truyen.j2/.ReaderActivity

    echo ""
    echo "🎉 THÀNH CÔNG RỰC RỠ! Ứng dụng đã được mở trên Samsung Galaxy J2 Prime."
else
    echo "⚠️  Không tìm thấy thiết bị ADB nào kết nối. Vui lòng cắm cáp và bật USB Debugging."
fi
