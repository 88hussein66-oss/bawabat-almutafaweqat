# دليل إضافة وتشغيل كود **بوابة المتفوقات** في **FlutterFlow** (أندرويد و iOS)

> **ملاحظة أمنية حول إخفاء رابط الاستضافة وتشفير المستخدمين:**
> - لا يُحفظ أي رابط استضافة صريح ولا أي اسم مستخدم أو كلمة مرور أو مفتاح تشفير داخل تطبيق الأندرويد أو الآيفون أو الويب، ولا يظهر في `AndroidManifest.xml` أو `manifest.webmanifest`.
> - يُمرّر **الرمز المشفر للاستضافة (`mtf1...`)** وقت البناء أو عبر `App State` المشفر، ويفك التطبيق تشفيره مؤقتاً في الذاكرة فقط وقت الاتصال بالخادم، بينما تبقى جميع تشفيرات المستخدمين أونلاين داخل الخادم حصراً.

---

## الخطوات في موقع FlutterFlow (`app.flutterflow.io`)

1. أنشئ مشروعاً جديداً (**Create New**) من **Settings & Integrations → App Details**:
   - **App Name:** `بوابة المتفوقات`
   - **Package Name:** `iq.edu.abu_edwad_baneen`
   - أضف اللغة العربية **Arabic (`ar`)** كافتراضية لتفعيل **RTL**.
2. من **Settings & Integrations → App Assets**:
   - ارفع أيقونة المدرسة الرسمية كـ **App Launcher Icon** و **Splash Screen**.
3. أضف الحزم الموجودة في `pubspec.yaml` داخل **Pubspec Dependencies**:
   `http`, `crypto`, `provider`, `flutter_secure_storage`, `image_picker`, `file_picker`, `pdf`, `printing`.
4. أنشئ **App State Variables**:
   - `sealedEndpoint` (`String` — فعّل **Persisted** و **Secure**) ← ضع فيه الرمز المشفر (`mtf1...`) فقط دون كتابة رابط الاستضافة الصريح.
   - `authToken` (`String` — فعّل **Persisted** و **Secure**).
   - `currentBuildId` (`String` — فعّل **Persisted**).
5. انسخ ملف `lib/config/endpoint_vault.dart` ودوال `lib/flutterflow/ff_custom_actions.dart` داخل **Custom Code → Custom Actions**.
6. أو ابنِ حزمة الأندرويد / الآيفون مباشرة بتمرير الرمز المشفر فقط وقت البناء:
   ```bash
   flutter pub get
   flutter build apk --release --dart-define=SEALED_API_ENDPOINT=mtf1_YOUR_SEALED_TOKEN
   flutter build ios --release --dart-define=SEALED_API_ENDPOINT=mtf1_YOUR_SEALED_TOKEN
   ```
