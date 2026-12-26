# ============================================================
# قواعد ProGuard / R8 — منصة ملاذ المعلم
# تحمي إضافات Capacitor الأصلية ومزوّد الملفات من الحذف أو التعتيم في بناء Release
# ============================================================
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keep class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod <methods>;
    public <init>(...);
}
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod *;
}
-keep class com.malaz.teacher.app.ApkSharePlugin { *; }
-keep class com.malaz.teacher.app.ApkShareCore { *; }
-keep class com.malaz.teacher.app.ApkShareCore$* { *; }
-keep class com.malaz.teacher.app.ApkFileProvider { *; }
-keep class com.malaz.teacher.app.PrintHtmlPlugin { *; }
-keep class com.malaz.teacher.app.MainActivity { *; }
-keep class **.ApkSharePlugin { *; }
-keep class **.ApkShareCore { *; }
-keep class **.ApkShareCore$* { *; }
-keep class **.ApkFileProvider { *; }
-keep class **.PrintHtmlPlugin { *; }
-keep class androidx.core.content.FileProvider { *; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
