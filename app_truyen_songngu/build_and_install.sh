#!/bin/bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SDK_DIR="/home/kvan185/KhanhVan/CongCu_Android_SDK"
BUILD_TOOLS="$SDK_DIR/build_env/android-14"
ANDROID_JAR="$SDK_DIR/build_env/android.jar"
ADB="$SDK_DIR/platform-tools/adb"
KEYSTORE="$SDK_DIR/build_scripts_and_apks/debug.keystore"

if [ ! -f "$KEYSTORE" ]; then
    KEYSTORE="$HOME/.gemini/antigravity/scratch/debug.keystore"
fi

echo "=================================================================="
echo "🚀 BIÊN DỊCH APP TRUYỆN SONG NGỮ (WEB-STYLE + TỐI ƯU J2 PRIME)"
echo "=================================================================="

rm -rf "$DIR/bin" "$DIR/gen"
mkdir -p "$DIR/bin/classes" "$DIR/gen"

echo "[1/7] Biên dịch tài nguyên res với aapt2..."
"$BUILD_TOOLS/aapt2" compile --dir "$DIR/res" -o "$DIR/bin/res.zip"

echo "[2/7] Liên kết tài nguyên và tạo R.java..."
"$BUILD_TOOLS/aapt2" link -o "$DIR/bin/app_base.apk" \
    -I "$ANDROID_JAR" \
    --manifest "$DIR/AndroidManifest.xml" \
    --java "$DIR/gen" \
    --auto-add-overlay \
    "$DIR/bin/res.zip"

echo "[3/7] Biên dịch mã nguồn Java (target Java 8, zero dependencies)..."
javac -encoding UTF-8 -source 8 -target 8 \
    -cp "$ANDROID_JAR:$DIR/gen" \
    -d "$DIR/bin/classes" \
    "$DIR/src/vn/truyen/songngu/"*.java "$DIR/gen/vn/truyen/songngu/R.java"

echo "[4/7] Chuẩn hóa bytecode tương thích D8..."
python3 "$DIR/tools/clean_classes.py" "$DIR/bin/classes"

echo "[5/7] Đóng gói classes.dex với d8 (min-api 23 / Android 6.0)..."
"$BUILD_TOOLS/d8" "$DIR/bin/classes/vn/truyen/songngu/"*.class \
    --lib "$ANDROID_JAR" \
    --min-api 23 \
    --output "$DIR/bin"

echo "[6/7] Đóng gói classes.dex vào APK..."
cd "$DIR/bin"
zip -q -u "app_base.apk" "classes.dex"
cd "$DIR"

echo "[7/7] Zipalign 4-byte & ký APK bằng apksigner..."
"$BUILD_TOOLS/zipalign" -f -p 4 "$DIR/bin/app_base.apk" "$DIR/bin/TruyenSongNgu.apk"

if [ ! -f "$KEYSTORE" ]; then
    mkdir -p "$(dirname "$KEYSTORE")"
    keytool -genkeypair -keystore "$KEYSTORE" -storepass android -alias androiddebugkey \
        -keypass android -dname "CN=Debug,O=Android,C=US" -validity 10000
fi

"$BUILD_TOOLS/apksigner" sign \
    --ks "$KEYSTORE" \
    --ks-pass pass:android \
    --key-pass pass:android \
    "$DIR/bin/TruyenSongNgu.apk"

APK_SIZE=$(stat -c%s "$DIR/bin/TruyenSongNgu.apk")
echo ""
echo "=================================================================="
echo "✅ BIÊN DỊCH HOÀN TẤT!"
echo "📦 File APK : $DIR/bin/TruyenSongNgu.apk"
echo "⚖️  Dung lượng: $((APK_SIZE / 1024)) KB (Siêu nhẹ cho Samsung J2 Prime)"
echo "=================================================================="

if [ "${1:-}" = "--build-only" ]; then
    exit 0
fi

echo ""
echo "🔍 Kiểm tra thiết bị ADB đang kết nối..."
DEVICE_COUNT=$("$ADB" devices | grep -v "List" | grep -w "device" | wc -l)

if [ "$DEVICE_COUNT" -gt 0 ]; then
    echo "📱 Đang cài đặt TruyenSongNgu.apk lên điện thoại..."
    "$ADB" install -r "$DIR/bin/TruyenSongNgu.apk"
    echo "🚀 Khởi chạy ứng dụng Truyện Song Ngữ..."
    "$ADB" shell am start -n vn.truyen.songngu/.MainActivity
    echo "🎉 Đã cài đặt & mở thành công!"
else
    echo "⚠️  Chưa thấy thiết bị cắm cáp ADB. File APK đã sẵn sàng tại: $DIR/bin/TruyenSongNgu.apk"
fi
