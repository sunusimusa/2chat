# Keep JavaScript bridge methods exposed to the Android WebView.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep the WebView bridge implementations used by JavaScript.
-keep class com.sunusimusa.twochat.MainActivity$OfflineBridge { *; }
-keep class com.sunusimusa.twochat.MainActivity$NativeVoiceBridge { *; }
