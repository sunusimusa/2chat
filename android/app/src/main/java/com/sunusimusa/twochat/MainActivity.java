package com.sunusimusa.twochat;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.Context;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.media.MediaRecorder;
import android.media.AudioManager;
import android.net.Uri;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkRequest;
import android.net.NetworkCapabilities;
import android.os.Bundle;
import android.os.Build;
import org.json.JSONObject;
import android.util.Base64;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.ViewGroup;
import android.widget.Toast;
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import java.util.Collections;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.InstallStateUpdatedListener;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.InstallStatus;
import com.google.android.play.core.install.model.UpdateAvailability;
import com.google.firebase.messaging.FirebaseMessaging;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {

static final String ACTION_FCM_TOKEN_REFRESHED =
"com.sunusimusa.twochat.FCM_TOKEN_REFRESHED";

    private BroadcastReceiver fcmTokenReceiver;
    private boolean fcmTokenReceiverRegistered = false;

    private WebView webView;
    private SwipeRefreshLayout swipeRefreshLayout;
    private ConnectivityManager connectivityManager;
    private ConnectivityManager.NetworkCallback networkCallback;
    private boolean offlinePageVisible = false;
    private int weakNetworkRetryCount = 0;
    private static final int MAX_WEAK_NETWORK_RETRIES = 3;
    private ValueCallback<Uri[]> filePathCallback;

    private String pendingFcmToken;

    private static final int APP_UPDATE_REQUEST_CODE = 1006;
    private static final long UPDATE_PROMPT_INTERVAL_MS = 7L * 24L * 60L * 60L * 1000L;
    private AppUpdateManager appUpdateManager;
    private boolean updateDialogVisible = false;
    private boolean updateCompletionDialogVisible = false;
    private boolean updateCompletionDeferred = false;
    private final InstallStateUpdatedListener updateStateListener = state -> {
        if (state.installStatus() == InstallStatus.DOWNLOADED) showDownloadedUpdateDialog();
    };

    private static final int FILE_CHOOSER_REQUEST = 1001;
    private static final int PERMISSION_REQUEST = 1002;
    private static final int NATIVE_AUDIO_PERMISSION_REQUEST = 1003;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 1004;
    private static final int CALL_AUDIO_PERMISSION_REQUEST = 1005;
    private static final int CONTACTS_PERMISSION_REQUEST = 1007;
    
    private static final String APP_URL =
            "https://twochat-vg3s.onrender.com";

    private PermissionRequest pendingPermissionRequest;

    private MediaRecorder mediaRecorder;
    private File recordingFile;
    private boolean nativeMessageBridgeInstalled = false;

    private boolean isNativeRecording = false;
    private boolean pendingNativeStart = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        swipeRefreshLayout = new SwipeRefreshLayout(this);
        webView = new WebView(this);

        WebSettings settings = webView.getSettings();

        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);

        // The app loads its UI from the trusted HTTPS origin and does not
        // require file:// access. Keep content:// access for user-selected
        // content while preventing pages from reading local app files.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            settings.setSafeBrowsingEnabled(true);
        }

        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setDatabaseEnabled(true);

        installNativeMessageBridge(webView);

        webView.setWebViewClient(new WebViewClient() {

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);

                // Private and group chats have their own scrollable message
                // lists. Disable outer pull-to-refresh on both chat pages so
                // normal up/down scrolling never triggers a full WebView reload.
                if (swipeRefreshLayout != null) {
                    boolean isChatPage = url != null
                            && (url.contains("/chat.html")
                            || url.contains("/group-chat.html"));
                    swipeRefreshLayout.setEnabled(!isChatPage);
                    swipeRefreshLayout.setRefreshing(false);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(
                    WebView view,
                    WebResourceRequest request
            ) {
                Uri uri = request.getUrl();

                if (TrustedWebOriginPolicy.isTrustedUrl(uri.toString())) {

                    return false;
                }

                // Open external HTTP(S) links in the device browser.
                // Other schemes are blocked to avoid launching unsafe intents.
                String scheme = uri.getScheme();
                if (request.isForMainFrame()
                        && ("https".equalsIgnoreCase(scheme)
                        || "http".equalsIgnoreCase(scheme))) {
                    try {
                        Intent externalIntent = new Intent(Intent.ACTION_VIEW, uri);
                        startActivity(externalIntent);
                    } catch (Exception e) {
                        Toast.makeText(
                                MainActivity.this,
                                "No app available to open this link.",
                                Toast.LENGTH_SHORT
                        ).show();
                    }
                }

                return true;
            }

            // Android 5.x and Android 6.x use this legacy callback, which
            // does not expose isForMainFrame. Keep trusted app navigation,
            // but block all external URLs here so a subframe cannot launch
            // an external activity on older Android versions.
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                Uri uri = Uri.parse(url);
                return !TrustedWebOriginPolicy.isTrustedUrl(uri.toString());
            }
            
        @Override
        public void onPageFinished(WebView view, String url) {
        super.onPageFinished(view, url);

            if (swipeRefreshLayout != null) {
                swipeRefreshLayout.setRefreshing(false);
            }

            weakNetworkRetryCount = 0;
            fcmRetryCount = 0;
            deliverFcmToken();
        }

        @Override
        public void onReceivedError(
                WebView view,
                WebResourceRequest request,
                android.webkit.WebResourceError error
        ) {
            super.onReceivedError(view, request, error);
            if (request != null && request.isForMainFrame()) {
                handleMainFrameLoadError();
            }
        }

        @SuppressWarnings("deprecation")
        @Override
        public void onReceivedError(
                WebView view,
                int errorCode,
                String description,
                String failingUrl
        ) {
            super.onReceivedError(view, errorCode, description, failingUrl);
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                handleMainFrameLoadError();
            }
        }
            
        });

        webView.setWebChromeClient(new WebChromeClient() {

            @Override
            public boolean onShowFileChooser(
                    WebView view,
                    ValueCallback<Uri[]> callback,
                    FileChooserParams params
            ) {
                if (filePathCallback != null) {
                    filePathCallback.onReceiveValue(null);
                }

                filePathCallback = callback;

                try {
                    Intent intent = params.createIntent();

                    startActivityForResult(
                            intent,
                            FILE_CHOOSER_REQUEST
                    );

                } catch (Exception e) {
                    filePathCallback.onReceiveValue(null);
                    filePathCallback = null;
                }

                return true;
            }

            @Override
            public void onPermissionRequest(
                    final PermissionRequest request
            ) {
                runOnUiThread(() -> handleWebPermission(request));
            }

            @Override
            public void onPermissionRequestCanceled(
                    PermissionRequest request
            ) {
                if (pendingPermissionRequest == request) {
                    pendingPermissionRequest = null;
                }
            }

        });

        swipeRefreshLayout.setColorSchemeResources(
                android.R.color.holo_blue_bright,
                android.R.color.holo_blue_dark,
                android.R.color.holo_green_dark
        );

        swipeRefreshLayout.setOnChildScrollUpCallback(
                (parent, child) -> webView != null
                        && webView.canScrollVertically(-1)
        );

        swipeRefreshLayout.setOnRefreshListener(() -> {
            if (webView != null) {
                webView.reload();
            } else {
                swipeRefreshLayout.setRefreshing(false);
            }
        });

        swipeRefreshLayout.addView(
                webView,
                new ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                )
        );

        setContentView(swipeRefreshLayout);
        registerNetworkCallback();

        appUpdateManager = AppUpdateManagerFactory.create(this);
        appUpdateManager.registerListener(updateStateListener);
        checkForAppUpdate();
        registerFcmTokenReceiver();

        requestNotificationPermission();

        FirebaseMessaging.getInstance().getToken()
                .addOnCompleteListener(task -> {

                    if (!task.isSuccessful()) {
                        android.util.Log.e(
                                "2ChatFCM",
                                "Failed to get FCM token",
                                task.getException()
                        );
                        return;
                    }

                    pendingFcmToken = task.getResult();

                    android.util.Log.d(
                            "2ChatFCM",
                            "FCM token received successfully."
                    );

                    deliverFcmToken();
                });

        openIncomingCallFromIntent(getIntent());
        openPagePostFromIntent(getIntent());
        if (getIntent() == null || (getIntent().getStringExtra("twochat_incoming_caller") == null && getIntent().getStringExtra("twochat_page_username") == null)) {
            webView.loadUrl(APP_URL + "/home.html");
        }
    }





    private void checkForAppUpdate() {
        if (appUpdateManager == null || isFinishing()) return;
        appUpdateManager.getAppUpdateInfo().addOnSuccessListener(info -> {
            if (isFinishing()) return;
            if (info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) {
                startImmediateUpdate(info);
                return;
            }
            if (info.updateAvailability() != UpdateAvailability.UPDATE_AVAILABLE) return;
            if (info.updatePriority() >= 4 && info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
                startImmediateUpdate(info);
                return;
            }
            if (!info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) return;
            if (!shouldShowOptionalUpdate(info.availableVersionCode())) return;
            runOnUiThread(() -> showOptionalUpdateDialog(info));
        }).addOnFailureListener(error ->
                android.util.Log.w("2ChatUpdate", "Update check unavailable.", error));
    }

    private boolean shouldShowOptionalUpdate(int availableVersionCode) {
        android.content.SharedPreferences prefs = getSharedPreferences("twochat_update_preferences", MODE_PRIVATE);
        int lastVersion = prefs.getInt("last_prompted_version", -1);
        long lastPrompt = prefs.getLong("last_prompted_at", 0L);
        return lastVersion != availableVersionCode
                || System.currentTimeMillis() - lastPrompt >= UPDATE_PROMPT_INTERVAL_MS;
    }

    private void rememberOptionalUpdatePrompt(int availableVersionCode) {
        getSharedPreferences("twochat_update_preferences", MODE_PRIVATE).edit()
                .putInt("last_prompted_version", availableVersionCode)
                .putLong("last_prompted_at", System.currentTimeMillis()).apply();
    }

    private void showOptionalUpdateDialog(AppUpdateInfo info) {
        if (updateDialogVisible || isFinishing()) return;
        updateDialogVisible = true;
        rememberOptionalUpdatePrompt(info.availableVersionCode());
        new AlertDialog.Builder(this)
                .setTitle("Update 2Chat")
                .setMessage("A newer version is available with improvements. You can update now or continue using 2Chat and do it later.")
                .setCancelable(true)
                .setPositiveButton("Update", (dialog, which) -> startFlexibleUpdate(info))
                .setNegativeButton("Later", (dialog, which) -> dialog.dismiss())
                .setOnDismissListener(dialog -> updateDialogVisible = false)
                .show();
    }

    private void startFlexibleUpdate(AppUpdateInfo info) {
        try {
            appUpdateManager.startUpdateFlowForResult(info, this,
                    AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(),
                    APP_UPDATE_REQUEST_CODE);
        } catch (Exception error) {
            android.util.Log.e("2ChatUpdate", "Could not start flexible update.", error);
        }
    }

    private void startImmediateUpdate(AppUpdateInfo info) {
        if (appUpdateManager == null || isFinishing()) return;
        try {
            if (info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
                appUpdateManager.startUpdateFlowForResult(info, this,
                        AppUpdateOptions.newBuilder(AppUpdateType.IMMEDIATE).build(),
                        APP_UPDATE_REQUEST_CODE);
            }
        } catch (Exception error) {
            android.util.Log.e("2ChatUpdate", "Could not start immediate update.", error);
        }
    }

    private void showDownloadedUpdateDialog() {
        if (updateCompletionDialogVisible || updateCompletionDeferred || isFinishing()) return;
        updateCompletionDialogVisible = true;
        runOnUiThread(() -> new AlertDialog.Builder(this)
                .setTitle("Update ready")
                .setMessage("The update has downloaded. Restart 2Chat now to finish installing it?")
                .setCancelable(false)
                .setPositiveButton("Restart now", (dialog, which) -> {
                    if (appUpdateManager != null) appUpdateManager.completeUpdate();
                    updateCompletionDialogVisible = false;
                })
                .setNegativeButton("Later", (dialog, which) -> {
                    updateCompletionDialogVisible = false;
                    updateCompletionDeferred = true;
                })
                .setOnCancelListener(dialog -> {
                    updateCompletionDialogVisible = false;
                    updateCompletionDeferred = true;
                })
                .show());
    }

    private void registerFcmTokenReceiver() {
    if (fcmTokenReceiverRegistered) {
        return;
    }

    fcmTokenReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (intent == null ||
                    !ACTION_FCM_TOKEN_REFRESHED.equals(intent.getAction())) {
                return;
            }

            String refreshedToken = intent.getStringExtra("fcm_token");

            if (refreshedToken == null || refreshedToken.trim().isEmpty()) {
                return;
            }

            pendingFcmToken = refreshedToken.trim();
            fcmRetryCount = 0;

            deliverFcmToken();
        }
    };

    IntentFilter filter = new IntentFilter(ACTION_FCM_TOKEN_REFRESHED);

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        registerReceiver(
                fcmTokenReceiver,
                filter,
                Context.RECEIVER_NOT_EXPORTED
        );
    } else {
        registerReceiver(fcmTokenReceiver, filter);
    }

    fcmTokenReceiverRegistered = true;
}

private void unregisterFcmTokenReceiver() {
    if (fcmTokenReceiverRegistered && fcmTokenReceiver != null) {
        try {
            unregisterReceiver(fcmTokenReceiver);
        } catch (IllegalArgumentException e) {
            android.util.Log.w(
                    "2ChatFCM",
                    "FCM receiver was already unregistered."
            );
        }

        fcmTokenReceiverRegistered = false;
        fcmTokenReceiver = null;
    }
}
    
private int fcmRetryCount = 0;
private static final int MAX_FCM_RETRIES = 15;

private void deliverFcmToken() {

    if (webView == null || pendingFcmToken == null) {
        return;
    }

    String safeToken = JSONObject.quote(pendingFcmToken);

    webView.evaluateJavascript(
            "(function() {" +
            "if (typeof window.on2ChatFCMToken === 'function') {" +
            "window.on2ChatFCMToken(" + safeToken + ");" +
            "return true;" +
            "}" +
            "return false;" +
            "})();",
            result -> {

                if ("true".equals(result)) {
                    fcmRetryCount = 0;

                    android.util.Log.d(
                            "2ChatFCM",
                            "FCM token delivered to JavaScript."
                    );

                } else if (fcmRetryCount < MAX_FCM_RETRIES) {

                    fcmRetryCount++;

                    webView.postDelayed(
                            this::deliverFcmToken,
                            1000
                    );

                } else {

                    android.util.Log.e(
                            "2ChatFCM",
                            "FCM delivery stopped after maximum retries."
                    );

                }
            }
    );
}
      

    private static final String APP_URL_HOST =
            "twochat-vg3s.onrender.com";

    private void requestNotificationPermission() {

    if (Build.VERSION.SDK_INT >= 33) {

        if (checkSelfPermission(
                Manifest.permission.POST_NOTIFICATIONS
        ) != PackageManager.PERMISSION_GRANTED) {

            requestPermissions(
                    new String[]{
                            Manifest.permission.POST_NOTIFICATIONS
                    },
                    NOTIFICATION_PERMISSION_REQUEST
            );
        }
    }
    }

    private void showMessage(String message) {
        Toast.makeText(
                this,
                message,
                Toast.LENGTH_LONG
        ).show();
    }

    // ==========================================
    // WEBVIEW PERMISSIONS
    // ==========================================

    private void handleWebPermission(PermissionRequest request) {

        if (isFinishing() || isDestroyed()) {
            request.deny();
            return;
        }

        Uri origin = request.getOrigin();

        if (!TrustedWebOriginPolicy.isTrustedUrl(origin.toString())) {

            request.deny();
            return;
        }

        if (pendingPermissionRequest != null) {
            request.deny();
            return;
        }

        List<String> androidPermissions = new ArrayList<>();
        List<String> allowedResources = new ArrayList<>();

        for (String resource : request.getResources()) {

            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) {

                allowedResources.add(resource);

                if (checkSelfPermission(
                        Manifest.permission.RECORD_AUDIO
                ) != PackageManager.PERMISSION_GRANTED) {

                    androidPermissions.add(
                            Manifest.permission.RECORD_AUDIO
                    );
                }

            } else if (
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
            ) {

                allowedResources.add(resource);

                if (checkSelfPermission(
                        Manifest.permission.CAMERA
                ) != PackageManager.PERMISSION_GRANTED) {

                    androidPermissions.add(
                            Manifest.permission.CAMERA
                    );
                }
            }
        }

        if (allowedResources.isEmpty()) {
            request.deny();
            return;
        }

        if (androidPermissions.isEmpty()) {
            grantWebPermission(request, allowedResources);
            return;
        }

        pendingPermissionRequest = request;

        requestPermissions(
                androidPermissions.toArray(new String[0]),
                PERMISSION_REQUEST
        );
    }

    private void grantWebPermission(
            PermissionRequest request,
            List<String> resources
    ) {
        try {
            request.grant(resources.toArray(new String[0]));
        } catch (Exception e) {
            request.deny();
        }
    }

    // ==========================================
    // NATIVE VOICE RECORDER
    // ==========================================

    private void handleMainFrameLoadError() {
        if (webView == null || isFinishing()) return;
        // A slow response is not the same as a disconnected device.
        // Retry the real page before replacing it with the offline screen.
        if (hasInternetConnection() && weakNetworkRetryCount < MAX_WEAK_NETWORK_RETRIES) {
            weakNetworkRetryCount++;
            webView.postDelayed(() -> {
                if (webView != null && !isFinishing() && !offlinePageVisible) {
                    webView.reload();
                }
            }, 1800L * weakNetworkRetryCount);
            return;
        }
        showOfflinePage();
    }

    private boolean hasInternetConnection() {
        if (connectivityManager == null) {
            connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        }
        if (connectivityManager == null) return false;

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network activeNetwork = connectivityManager.getActiveNetwork();
                if (activeNetwork == null) return false;
                NetworkCapabilities capabilities =
                        connectivityManager.getNetworkCapabilities(activeNetwork);
                return capabilities != null
                        && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
            }

            android.net.NetworkInfo activeInfo = connectivityManager.getActiveNetworkInfo();
            return activeInfo != null && activeInfo.isConnected();
        } catch (Exception error) {
            android.util.Log.w("2ChatNetwork", "Could not inspect active network.", error);
            return false;
        }
    }

    private void returnToAppWhenOnline() {
        if (offlinePageVisible && webView != null && !isFinishing() && hasInternetConnection()) {
            offlinePageVisible = false;
            webView.postDelayed(() -> {
                if (webView != null && !isFinishing()) {
                    webView.loadUrl(APP_URL + "/home.html");
                }
            }, 800);
        }
    }

    private void registerNetworkCallback() {
        connectivityManager = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (connectivityManager == null) return;

        networkCallback = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network network) {
                runOnUiThread(() -> returnToAppWhenOnline());
            }

            @Override
            public void onCapabilitiesChanged(Network network, NetworkCapabilities capabilities) {
                if (capabilities != null
                        && capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) {
                    runOnUiThread(() -> returnToAppWhenOnline());
                }
            }

            @Override
            public void onLost(Network network) {
                runOnUiThread(() -> {
                    // A device may have Wi-Fi and mobile data at the same time.
                    // Losing one network must not force the app offline if another remains active.
                    if (!hasInternetConnection() && !offlinePageVisible
                            && webView != null && !isFinishing()) {
                        String currentUrl = webView.getUrl();
                        if (currentUrl != null && currentUrl.startsWith(APP_URL)) {
                            showOfflinePage();
                        }
                    }
                });
            }
        };

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                connectivityManager.registerDefaultNetworkCallback(networkCallback);
            } else {
                connectivityManager.registerNetworkCallback(
                        new NetworkRequest.Builder()
                                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                                .build(),
                        networkCallback
                );
            }
        } catch (Exception error) {
            android.util.Log.w("2ChatNetwork", "Could not register network callback.", error);
        }
    }

    private void showOfflinePage() {
        if (webView == null || isFinishing()) return;
        offlinePageVisible = true;
        if (swipeRefreshLayout != null) swipeRefreshLayout.setRefreshing(false);

        String offlineHtml =
                "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'>" +
                "<meta name='theme-color' content='#ffffff'><style>" +
                "*{box-sizing:border-box}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;" +
                "padding:24px;background:#ffffff;color:#0f172a;font-family:Arial,sans-serif;text-align:center}" +
                ".card{width:100%;max-width:380px}.brand{font-size:24px;font-weight:800;letter-spacing:.5px;margin-bottom:34px;color:#168bff}" +
                ".symbol{font-size:48px;margin-bottom:18px}h1{font-size:23px;margin:0 0 10px;color:#0f172a}" +
                "p{color:#475569;line-height:1.6;font-size:15px;margin:0}" +
                ".status{display:inline-flex;align-items:center;gap:8px;margin-top:22px;padding:9px 13px;" +
                "border:1px solid #cbd5e1;border-radius:30px;color:#b45309;font-size:13px}" +
                ".dot{width:8px;height:8px;border-radius:50%;background:#f59e0b;animation:pulse 1.4s infinite}" +
                "@keyframes pulse{50%{opacity:.3}}" +
                "</style></head><body><main class='card'><div class='brand'>2Chat</div><div class='symbol'>📡</div>" +
                "<h1>You're offline</h1><p>2Chat is trying to reconnect. Your app will open automatically when the connection is ready.</p>" +
                "<div class='status'><span class='dot'></span><span>Waiting for network…</span></div>" +
                "</main><script>setTimeout(function(){location.replace('/home.html');},7000);</script></body></html>";

        webView.loadDataWithBaseURL(APP_URL + "/", offlineHtml, "text/html", "UTF-8", null);
    }

    /**
     * Installs a frame-aware bridge. If the current Android System WebView does not
     * support both required features, native-only conveniences stay unavailable;
     * the app's normal web fallbacks remain usable.
     */
    private void installNativeMessageBridge(WebView target) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)
                || !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) {
            android.util.Log.w("2ChatBridge", "Secure WebView messaging is unavailable; native bridge disabled.");
            return;
        }

        try {
            WebViewCompat.addWebMessageListener(
                    target,
                    "TwoChatNativeBridge",
                    Collections.singleton("https://twochat-vg3s.onrender.com"),
                    (view, message, sourceOrigin, isMainFrame, replyProxy) -> {
                        if (!NativeBridgeMessagePolicy.isAllowedMessage(
                                sourceOrigin == null ? null : sourceOrigin.toString(),
                                isMainFrame)) {
                            android.util.Log.w("2ChatBridge", "Rejected message from untrusted frame or origin.");
                            return;
                        }
                        handleNativeBridgeMessage(message.getData());
                    }
            );

            String adapterScript =
                    "(function(){"
                    + "if(window!==window.top||!window.TwoChatNativeBridge)return;"
                    + "const send=(action,extra)=>window.TwoChatNativeBridge.postMessage("
                    + "JSON.stringify(Object.assign({action:action},extra||{})));"
                    + "const api=Object.freeze({"
                    + "requestContacts:()=>send('requestContacts'),"
                    + "setCallSpeakerphone:enabled=>send('setCallSpeakerphone',{enabled:!!enabled}),"
                    + "resetCallAudioMode:()=>send('resetCallAudioMode'),"
                    + "requestCallMicrophonePermission:()=>send('requestCallMicrophonePermission'),"
                    + "startRecording:()=>send('startRecording'),"
                    + "stopRecording:()=>send('stopRecording'),"
                    + "cancelRecording:()=>send('cancelRecording')"
                    + "});"
                    + "Object.defineProperty(window,'AndroidVoiceRecorder',{value:api,"
                    + "writable:false,configurable:false});"
                    + "})();";

            WebViewCompat.addDocumentStartJavaScript(
                    target,
                    adapterScript,
                    Collections.singleton("https://twochat-vg3s.onrender.com")
            );
            nativeMessageBridgeInstalled = true;
        } catch (RuntimeException error) {
            if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
                try {
                    WebViewCompat.removeWebMessageListener(target, "TwoChatNativeBridge");
                } catch (RuntimeException cleanupError) {
                    android.util.Log.w("2ChatBridge", "Could not clean up partial bridge installation.", cleanupError);
                }
            }
            nativeMessageBridgeInstalled = false;
            android.util.Log.e("2ChatBridge", "Could not install secure WebView bridge.", error);
        }
    }

    private void setCallAudioRoute(boolean useSpeaker) {
        if (isFinishing() || isDestroyed()) return;
        AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return;
        try {
            audioManager.setMode(AudioManager.MODE_IN_COMMUNICATION);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                int wantedType = useSpeaker
                        ? android.media.AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                        : android.media.AudioDeviceInfo.TYPE_BUILTIN_EARPIECE;
                android.media.AudioDeviceInfo target = null;
                for (android.media.AudioDeviceInfo device : audioManager.getAvailableCommunicationDevices()) {
                    if (device.getType() == wantedType) {
                        target = device;
                        break;
                    }
                }
                if (target != null) {
                    if (!audioManager.setCommunicationDevice(target)) {
                        android.util.Log.w("2ChatCallAudio", "Android rejected the requested communication device.");
                    }
                } else {
                    android.util.Log.w("2ChatCallAudio", "Requested call output device is unavailable: " + wantedType);
                    if (useSpeaker) audioManager.clearCommunicationDevice();
                }
            } else {
                audioManager.setSpeakerphoneOn(useSpeaker);
            }
        } catch (Exception error) {
            android.util.Log.e("2ChatCallAudio", "Could not change call audio route.", error);
        }
    }

    private void resetCallAudioMode() {
        AudioManager audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (audioManager == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                audioManager.clearCommunicationDevice();
            } else {
                audioManager.setSpeakerphoneOn(false);
            }
            audioManager.setMode(AudioManager.MODE_NORMAL);
        } catch (Exception error) {
            android.util.Log.e("2ChatCallAudio", "Could not reset call audio mode.", error);
        }
    }

    private void handleNativeBridgeMessage(String rawMessage) {
        if (rawMessage == null || rawMessage.length() > 4096 || isFinishing() || isDestroyed()) {
            return;
        }

        try {
            JSONObject payload = new JSONObject(rawMessage);
            String action = payload.optString("action", "");
            switch (action) {
                case "requestContacts":
                    runOnUiThread(this::requestDeviceContacts);
                    break;
                case "setCallSpeakerphone":
                    boolean enabled = payload.optBoolean("enabled", false);
                    runOnUiThread(() -> setCallAudioRoute(enabled));
                    break;
                case "resetCallAudioMode":
                    runOnUiThread(this::resetCallAudioMode);
                    break;
                case "requestCallMicrophonePermission":
                    runOnUiThread(() -> requestNativeCallMicrophonePermission());
                    break;
                case "startRecording":
                    runOnUiThread(this::startNativeRecording);
                    break;
                case "stopRecording":
                    runOnUiThread(this::stopNativeRecording);
                    break;
                case "cancelRecording":
                    runOnUiThread(this::cancelNativeRecording);
                    break;
                default:
                    android.util.Log.w("2ChatBridge", "Rejected unknown native bridge action.");
                    break;
            }
        } catch (Exception error) {
            android.util.Log.w("2ChatBridge", "Rejected malformed native bridge message.", error);
        }
    }

    private void requestNativeCallMicrophonePermission() {
        if (isFinishing() || isDestroyed()) {
            callJavascript("window.on2ChatMicrophonePermissionResult && window.on2ChatMicrophonePermissionResult(false);");
            return;
        }

        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO)
                == PackageManager.PERMISSION_GRANTED) {
            callJavascript("window.on2ChatMicrophonePermissionResult && window.on2ChatMicrophonePermissionResult(true);");
            return;
        }

        requestPermissions(
                new String[]{Manifest.permission.RECORD_AUDIO},
                CALL_AUDIO_PERMISSION_REQUEST
        );
    }

    private void requestDeviceContacts() {
        if (isFinishing() || isDestroyed()) {
            callJavascript("window.on2ChatContactsResult && window.on2ChatContactsResult({success:false,message:'App is not available.'});");
            return;
        }
        if (checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.READ_CONTACTS}, CONTACTS_PERMISSION_REQUEST);
            return;
        }
        readDeviceContacts();
    }

    private void readDeviceContacts() {
        org.json.JSONArray numbers = new org.json.JSONArray();
        android.database.Cursor cursor = null;
        try {
            cursor = getContentResolver().query(
                    android.provider.ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[]{android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER},
                    null, null, null
            );
            if (cursor != null) {
                int column = cursor.getColumnIndex(android.provider.ContactsContract.CommonDataKinds.Phone.NUMBER);
                while (cursor.moveToNext() && numbers.length() < 1000) {
                    if (column >= 0) {
                        String number = cursor.getString(column);
                        if (number != null && !number.trim().isEmpty()) numbers.put(number.trim());
                    }
                }
            }
            callJavascript("window.on2ChatContactsResult && window.on2ChatContactsResult({success:true,phoneNumbers:" + numbers.toString() + "});");
        } catch (Exception error) {
            android.util.Log.e("2ChatContacts", "Could not read contacts.", error);
            callJavascript("window.on2ChatContactsResult && window.on2ChatContactsResult({success:false,message:'Could not read device contacts.'});");
        } finally {
            if (cursor != null) cursor.close();
        }
    }

    private void startNativeRecording() {

        if (isFinishing() || isDestroyed()) {
            return;
        }

        if (isNativeRecording) {
            return;
        }

        if (checkSelfPermission(
                Manifest.permission.RECORD_AUDIO
        ) != PackageManager.PERMISSION_GRANTED) {

            pendingNativeStart = true;

            requestPermissions(
                    new String[]{
                            Manifest.permission.RECORD_AUDIO
                    },
                    NATIVE_AUDIO_PERMISSION_REQUEST
            );

            return;
        }

        try {

            recordingFile = File.createTempFile(
                    "2chat_voice_",
                    ".m4a",
                    getCacheDir()
            );

            mediaRecorder = new MediaRecorder();

            mediaRecorder.setAudioSource(
                    MediaRecorder.AudioSource.MIC
            );

            mediaRecorder.setOutputFormat(
                    MediaRecorder.OutputFormat.MPEG_4
            );

            mediaRecorder.setAudioEncoder(
                    MediaRecorder.AudioEncoder.AAC
            );

            mediaRecorder.setAudioEncodingBitRate(64000);
            mediaRecorder.setAudioSamplingRate(44100);

            mediaRecorder.setOutputFile(
                    recordingFile.getAbsolutePath()
            );

            mediaRecorder.prepare();
            mediaRecorder.start();

            isNativeRecording = true;

            callJavascript(
                    "window.onNativeVoiceRecordingStarted && " +
                    "window.onNativeVoiceRecordingStarted();"
            );

        } catch (Exception e) {

            releaseRecorder();

            sendNativeError(
                    "Could not start native recording: " +
                    e.getMessage()
            );
        }
    }

    private void stopNativeRecording() {

        if (!isNativeRecording || mediaRecorder == null) {
            return;
        }

        try {

            mediaRecorder.stop();

            isNativeRecording = false;

            mediaRecorder.reset();
            mediaRecorder.release();
            mediaRecorder = null;

            if (recordingFile == null || !recordingFile.exists()) {
                sendNativeError("Recording file was not created.");
                return;
            }

            new Thread(() -> {

                try {

                    byte[] audioBytes = new byte[
                            (int) recordingFile.length()
                    ];

                    FileInputStream input =
                            new FileInputStream(recordingFile);

                    int offset = 0;
                    int count;

                    while (offset < audioBytes.length
                            && (count = input.read(
                            audioBytes,
                            offset,
                            audioBytes.length - offset
                    )) != -1) {

                        offset += count;
                    }

                    input.close();

                    if (offset == 0) {
                        throw new IOException("Empty recording.");
                    }

                    String base64Audio = Base64.encodeToString(
                            audioBytes,
                            Base64.NO_WRAP
                    );

                    runOnUiThread(() -> {

                        callJavascript(
                                "window.onNativeVoiceRecordingStopped && " +
                                "window.onNativeVoiceRecordingStopped('" +
                                base64Audio +
                                "');"
                        );

                        deleteRecordingFile();
                    });

                } catch (Exception e) {

                    runOnUiThread(() -> {

                        sendNativeError(
                                "Could not read recording: " +
                                e.getMessage()
                        );

                        deleteRecordingFile();
                    });
                }

            }).start();

        } catch (RuntimeException e) {

            releaseRecorder();

            deleteRecordingFile();

            sendNativeError(
                    "Recording could not be stopped: " +
                    e.getMessage()
            );
        }
    }

    private void cancelNativeRecording() {

        pendingNativeStart = false;

        if (isNativeRecording && mediaRecorder != null) {

            try {
                mediaRecorder.stop();
            } catch (Exception ignored) {
            }
        }

        releaseRecorder();
        deleteRecordingFile();

        isNativeRecording = false;

        callJavascript(
                "window.onNativeVoiceRecordingCancelled && " +
                "window.onNativeVoiceRecordingCancelled();"
        );
    }

    private void releaseRecorder() {

        if (mediaRecorder != null) {

            try {
                mediaRecorder.reset();
            } catch (Exception ignored) {
            }

            try {
                mediaRecorder.release();
            } catch (Exception ignored) {
            }

            mediaRecorder = null;
        }

        isNativeRecording = false;
    }

    private void deleteRecordingFile() {

        if (recordingFile != null) {

            if (recordingFile.exists()) {
                recordingFile.delete();
            }

            recordingFile = null;
        }
    }

    private void sendNativeError(String message) {
        String safeMessage = message == null
                ? "Unknown recording error"
                : message;

        callJavascript(
                "window.onNativeVoiceRecordingError && " +
                "window.onNativeVoiceRecordingError(" +
                JSONObject.quote(safeMessage) +
                ");"
        );
    }

    private void callJavascript(String javascript) {

        runOnUiThread(() -> {

            if (webView != null && !isFinishing()) {
                webView.evaluateJavascript(
                        javascript,
                        null
                );
            }
        });
    }

    // ==========================================
    // ANDROID PERMISSION RESULT
    // ==========================================

    @Override
    public void onRequestPermissionsResult(
            int requestCode,
            String[] permissions,
            int[] grantResults
    ) {
        super.onRequestPermissionsResult(
                requestCode,
                permissions,
                grantResults
        );

                if (requestCode == NOTIFICATION_PERMISSION_REQUEST) {

            boolean granted = Build.VERSION.SDK_INT < 33
                    || checkSelfPermission(
                    Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED;

            if (granted) {
                android.util.Log.d(
                        "2ChatFCM",
                        "Notification permission granted."
                );
            } else {
                android.util.Log.w(
                        "2ChatFCM",
                        "Notification permission denied."
                );
            }

            return;
        }

        if (requestCode == CONTACTS_PERMISSION_REQUEST) {
            boolean granted = checkSelfPermission(Manifest.permission.READ_CONTACTS) == PackageManager.PERMISSION_GRANTED;
            if (granted) readDeviceContacts();
            else callJavascript("window.on2ChatContactsResult && window.on2ChatContactsResult({success:false,message:'Contacts permission was denied.'});");
            return;
        }

        if (requestCode == CALL_AUDIO_PERMISSION_REQUEST) {
            boolean granted = checkSelfPermission(
                    Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED;
            callJavascript(
                    "window.on2ChatMicrophonePermissionResult && " +
                    "window.on2ChatMicrophonePermissionResult(" + granted + ");"
            );
            return;
        }

        if (requestCode == NATIVE_AUDIO_PERMISSION_REQUEST) {

            boolean granted =
                    checkSelfPermission(
                            Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED;

            if (pendingNativeStart && granted) {

                pendingNativeStart = false;
                startNativeRecording();

            } else {

                pendingNativeStart = false;

                sendNativeError(
                        "Android microphone permission was denied."
                );
            }

            return;
        }

        if (requestCode != PERMISSION_REQUEST) {
            return;
        }

        PermissionRequest request = pendingPermissionRequest;

        pendingPermissionRequest = null;

        if (request == null) {
            return;
        }

        if (permissions == null || grantResults == null) {
            request.deny();
            return;
        }

        List<String> resourcesToGrant = new ArrayList<>();

        for (String resource : request.getResources()) {

            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)
                    && checkSelfPermission(
                    Manifest.permission.RECORD_AUDIO
            ) == PackageManager.PERMISSION_GRANTED) {

                resourcesToGrant.add(resource);

            } else if (
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)
                            && checkSelfPermission(
                            Manifest.permission.CAMERA
                    ) == PackageManager.PERMISSION_GRANTED) {

                resourcesToGrant.add(resource);
            }
        }

        if (!resourcesToGrant.isEmpty()) {
            grantWebPermission(request, resourcesToGrant);
        } else {
            request.deny();
        }
    }

    // ==========================================
    // FILE CHOOSER
    // ==========================================

    @Override
    protected void onActivityResult(
            int requestCode,
            int resultCode,
            Intent data
    ) {
        super.onActivityResult(
                requestCode,
                resultCode,
                data
        );

        if (requestCode == APP_UPDATE_REQUEST_CODE) {
            checkForAppUpdate();
            return;
        }
        if (requestCode != FILE_CHOOSER_REQUEST) {
            return;
        }

        if (filePathCallback == null) {
            return;
        }

        Uri[] results = null;

        if (resultCode == RESULT_OK && data != null) {

            if (data.getDataString() != null) {

                results = new Uri[]{
                        Uri.parse(data.getDataString())
                };

            } else if (data.getClipData() != null) {

                int count = data.getClipData().getItemCount();

                results = new Uri[count];

                for (int i = 0; i < count; i++) {

                    results[i] = data.getClipData()
                            .getItemAt(i)
                            .getUri();
                }
            }
        }

        filePathCallback.onReceiveValue(results);
        filePathCallback = null;
    }

    // ==========================================
    // BACK BUTTON
    // ==========================================

    private long lastBackPressedAt = 0L;

    @Override
    public void onBackPressed() {
        if (isNativeRecording) {
            cancelNativeRecording();
            return;
        }

        if (webView != null) {
            android.webkit.WebBackForwardList history = webView.copyBackForwardList();
            int currentIndex = history.getCurrentIndex();
            for (int i = currentIndex - 1; i >= 0; i--) {
                String previousUrl = history.getItemAtIndex(i).getUrl();
                if (previousUrl == null || !TrustedWebOriginPolicy.isTrustedUrl(previousUrl)) continue;
                Uri previousUri = Uri.parse(previousUrl);
                String previousPath = previousUri.getPath() == null ? "" : previousUri.getPath();
                // Never let Android Back return an authenticated user to the login screen.
                if (previousPath.endsWith("/login.html") || previousPath.endsWith("/index.html")) continue;
                webView.goBackOrForward(i - currentIndex);
                return;
            }
        }

        // At the app's root, keep the signed-in session intact and require a second Back to exit.
        long now = System.currentTimeMillis();
        if (now - lastBackPressedAt < 2000L) {
            finish();
        } else {
            lastBackPressedAt = now;
            Toast.makeText(this, "Press Back again to exit 2Chat", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openIncomingCallFromIntent(intent);
        openPagePostFromIntent(intent);
    }

    private void openPagePostFromIntent(Intent intent) {
        if (intent == null || webView == null) return;
        String username = intent.getStringExtra("twochat_page_username");
        if (username == null || username.trim().isEmpty()) return;
        String postId = intent.getStringExtra("twochat_page_post_id");
        String targetUrl = APP_URL + "/pages/view.html?username=" + Uri.encode(username.trim());
        if (postId != null && !postId.trim().isEmpty()) targetUrl += "&post=" + Uri.encode(postId.trim());
        final WebView targetWebView = webView;
        final String pageUrl = targetUrl;
        targetWebView.post(() -> targetWebView.loadUrl(pageUrl));
        intent.removeExtra("twochat_page_username");
        intent.removeExtra("twochat_page_post_id");
    }

    private void openIncomingCallFromIntent(Intent intent) {
        if (intent == null || webView == null) return;
        String caller = intent.getStringExtra("twochat_incoming_caller");
        String callId = intent.getStringExtra("twochat_incoming_call_id");
        if (caller == null || caller.trim().isEmpty()) return;

        String targetUrl = APP_URL + "/chat.html?user=" + Uri.encode(caller.trim());
        webView.post(() -> webView.loadUrl(targetUrl));
        intent.removeExtra("twochat_incoming_caller");
        intent.removeExtra("twochat_incoming_call_id");
    }

    @Override
    protected void onResume() {
        super.onResume();

        if (appUpdateManager != null) {
            appUpdateManager.getAppUpdateInfo().addOnSuccessListener(info -> {
                if (info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS) {
                    startImmediateUpdate(info);
                } else if (info.installStatus() == InstallStatus.DOWNLOADED) {
                    showDownloadedUpdateDialog();
                }
            });
        }
        if (webView != null) {
            webView.post(() -> webView.evaluateJavascript(
                    "if (window.twoChatSetForeground) { window.twoChatSetForeground(true); }" +
                    "if (window.refreshHomeIfNeeded) { window.refreshHomeIfNeeded(); }",
                    null
            ));
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.evaluateJavascript(
                    "if (window.twoChatSetForeground) { window.twoChatSetForeground(false); }",
                    null
            );
        }
        super.onPause();
    }

    // ==========================================
    // DESTROY
    // ==========================================

    @Override
    protected void onDestroy() {

        unregisterFcmTokenReceiver();
        if (connectivityManager != null && networkCallback != null) {
            try {
                connectivityManager.unregisterNetworkCallback(networkCallback);
            } catch (Exception error) {
                android.util.Log.w("2ChatNetwork", "Network callback was already unregistered.", error);
            }
            networkCallback = null;
        }
        if (appUpdateManager != null) appUpdateManager.unregisterListener(updateStateListener);

        pendingNativeStart = false;

        if (pendingPermissionRequest != null) {
            pendingPermissionRequest.deny();
            pendingPermissionRequest = null;
        }

        if (filePathCallback != null) {
            filePathCallback.onReceiveValue(null);
            filePathCallback = null;
        }

        releaseRecorder();
        deleteRecordingFile();

        if (webView != null) {

            if (nativeMessageBridgeInstalled
                    && WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
                try {
                    WebViewCompat.removeWebMessageListener(webView, "TwoChatNativeBridge");
                } catch (RuntimeException error) {
                    android.util.Log.w("2ChatBridge", "Could not remove secure WebView listener.", error);
                }
            }
            nativeMessageBridgeInstalled = false;

            webView.stopLoading();
            if (swipeRefreshLayout != null) {
                swipeRefreshLayout.setOnRefreshListener(null);
                swipeRefreshLayout.removeView(webView);
            }
            webView.destroy();
            webView = null;
        }

        super.onDestroy();
    }
}
