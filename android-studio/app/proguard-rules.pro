-optimizationpasses 5
-dontusemixedcaseclassnames
-dontskipnonpubliclibraryclasses
-allowaccessmodification
-repackageclasses 'iq.edu.abu_edwad_baneen.o'
-overloadaggressively

# إزالة السجلات البرمجية وبيانات التتبع في نسخة الإصدار لحماية التطبيق عند التفكيك
-assumenosideeffects class android.util.Log {
    public static boolean isLoggable(java.lang.String, int);
    public static int v(...);
    public static int i(...);
    public static int d(...);
    public static int w(...);
    public static int e(...);
}

-keepclassmembers class iq.edu.abu_edwad_baneen.MainActivity$* {
    @android.webkit.JavascriptInterface <methods>;
}
