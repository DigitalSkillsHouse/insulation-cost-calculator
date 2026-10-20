# Flutter specific rules
-keep class io.flutter.** { *; }
-keep class io.flutter.embedding.** { *; }
-dontwarn io.flutter.embedding.**

# Keep Google Fonts
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.android.gms.**

# Keep url_launcher
-keep class androidx.browser.** { *; }

# Keep math_expressions
-keep class net.objecthunter.exp4j.** { *; }

# Keep general Android components
-keepattributes *Annotation*
-keepattributes Signature
-keepattributes Exceptions

# Suppress warnings for missing classes
-dontwarn java.lang.invoke.**
-dontwarn **$$Lambda$*
