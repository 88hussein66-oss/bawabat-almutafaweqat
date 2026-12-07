# بوابة المتفوقات — مشروع Android Studio الكامل (`iq.edu.abu_edwad_baneen`)

## متطلبات البناء
1. افتح هذا المجلد داخل **Android Studio** (AGP 8.7.3 + Kotlin 2.0.21 + Java 17).
2. لتوليد حزمة الإنتاج بصيغة `.aab` أو `.apk` مع تمرير الرمز المشفر للاستضافة (`mtf1...`) دون كشف رابط الاستضافة داخل الكود:
   ```bash
   ./gradlew bundleRelease -PSEALED_PORTAL_ENDPOINT="mtf1_YOUR_SEALED_TOKEN"
   ```
   أو أضف ملف `app/src/main/assets/cfg.dat` يحتوي على رمز `mtf1...` فقط.
3. لتوقيع النسخة الرسمية للنشر على **Google Play Console** دون تحذيرات، أنشئ ملف `keystore.properties` في جذر هذا المشروع أو مرّر متغيرات البيئة (`ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`).
