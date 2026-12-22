package com.mahdi.poultrydashboard;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.net.Uri;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;

import org.json.JSONObject;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public final class MainActivity extends Activity {
    private static final int SAVE_PRODUCTION_CSV = 417;
    private String pendingProductionCsv;

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != SAVE_PRODUCTION_CSV) return;
        String csv = pendingProductionCsv;
        pendingProductionCsv = null;
        if (resultCode != RESULT_OK) {
            sendEventToDashboard("csv_export_status", "CSV export cancelled.");
            return;
        }
        Uri destination = data == null ? null : data.getData();
        if (csv == null || destination == null || !"content".equals(destination.getScheme())) {
            sendEventToDashboard("csv_export_status", "Could not save CSV. Please try again.");
            return;
        }
        try (OutputStream stream = getContentResolver().openOutputStream(destination, "wt")) {
            if (stream == null) throw new java.io.IOException("No document stream");
            stream.write(csv.getBytes(StandardCharsets.UTF_8));
            sendEventToDashboard("csv_export_status", "CSV saved.");
        } catch (Exception error) {
            sendEventToDashboard("csv_export_status", "Could not save CSV. Please try again.");
        }
    }
    private static final int NOTIFICATION_PERMISSION_REQUEST = 33;
    private WebView dashboard;
    private boolean receiverRegistered;
    private final java.util.concurrent.ExecutorService accountExecutor=java.util.concurrent.Executors.newSingleThreadExecutor();

    private final BroadcastReceiver cloudEvents = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String type = intent.getStringExtra(CloudForegroundService.EXTRA_EVENT_TYPE);
            String data = intent.getStringExtra(CloudForegroundService.EXTRA_EVENT_DATA);
            sendEventToDashboard(type, data);
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        requestNotificationPermission();

        dashboard = new WebView(this);
        WebSettings settings = dashboard.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setBlockNetworkLoads(true);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        dashboard.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request){return !isDashboardUrl(request.getUrl().toString());}
            @Override public boolean shouldOverrideUrlLoading(WebView view,String url){return !isDashboardUrl(url);}
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if(isDashboardUrl(url))dispatchCurrentState();
            }
        });
        dashboard.setWebChromeClient(new WebChromeClient());
        dashboard.addJavascriptInterface(new NativeBridge(), "ElMajdNative");
        SystemBarLayout.attach(this, dashboard, getColor(R.color.dashboard_background));

        if (savedInstanceState == null) {
            dashboard.loadUrl("file:///android_asset/index.html");
        } else {
            dashboard.restoreState(savedInstanceState);
            if(!isDashboardUrl(dashboard.getUrl()))dashboard.loadUrl("file:///android_asset/index.html");
        }
    }

    private static boolean isDashboardUrl(String url){return "file:///android_asset/index.html".equals(url);}

    @Override
    protected void onStart() {
        super.onStart();
        IntentFilter filter = new IntentFilter(CloudForegroundService.ACTION_EVENT);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(cloudEvents, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(cloudEvents, filter);
        }
        receiverRegistered = true;
        dispatchCurrentState();
    }

    @Override
    protected void onStop() {
        if (receiverRegistered) {
            unregisterReceiver(cloudEvents);
            receiverRegistered = false;
        }
        super.onStop();
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_PERMISSION_REQUEST);
        }
    }

    private void startMonitoring(
        String supabaseEmail,
        String supabasePassword,
        boolean remember
    ) {
        Intent service = new Intent(this, CloudForegroundService.class)
            .setAction(CloudForegroundService.ACTION_START)
            .putExtra(CloudForegroundService.EXTRA_USERNAME, supabaseEmail)
            .putExtra(CloudForegroundService.EXTRA_PASSWORD, supabasePassword)
            .putExtra(CloudForegroundService.EXTRA_REMEMBER, remember);
        startForegroundService(service);
    }

    private void startSavedMonitoring() {
        Intent service = new Intent(this, CloudForegroundService.class)
            .setAction(CloudForegroundService.ACTION_START);
        startForegroundService(service);
    }

    private void dispatchCurrentState() {
        if (dashboard == null) return;
        android.content.SharedPreferences state = getSharedPreferences("elmajd_runtime", MODE_PRIVATE);
        String connection = state.getString("connection_state", null);
        String cloudConnection = state.getString("cloud_connection_state", null);
        String deviceStatus = state.getString("device_status", null);
        String latest = state.getString("latest_payload", null);
        String productionHistory = state.getString("production_history", null);
        String configuration = state.getString("configuration", null);
        if (connection != null) sendEventToDashboard("connection", connection);
        if (cloudConnection != null) sendEventToDashboard("cloud_connection", cloudConnection);
        if (deviceStatus != null) sendEventToDashboard("device_status", deviceStatus);
        if (latest != null) sendEventToDashboard("telemetry", latest);
        if (productionHistory != null) sendEventToDashboard("production_history", productionHistory);
        if (configuration != null) sendEventToDashboard("configuration", configuration);
        sendEventToDashboard("push_status",state.getString("push_status","Sign in to register this phone"));
        if(getIntent().getBooleanExtra("open_alarms",false)){sendEventToDashboard("open_alarms","");getIntent().removeExtra("open_alarms");}
    }

    @Override protected void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);dispatchCurrentState();}

    private void sendEventToDashboard(String type, String data) {
        final WebView view=dashboard;
        if (view == null || type == null) return;
        String script = "window.elMajdNativeEvent&&window.elMajdNativeEvent("
            + JSONObject.quote(type) + "," + JSONObject.quote(data == null ? "" : data) + ")";
        view.post(() -> {if(dashboard==view)view.evaluateJavascript(script, null);});
    }

    private final class NativeBridge {
        @JavascriptInterface
        public void recoverAccount(String action,String payload) {
            accountExecutor.execute(() -> {
                try {
                    JSONObject input=new JSONObject(payload);
                    SupabaseClient recoveryClient=new SupabaseClient();
                    if("request".equals(action))recoveryClient.requestPasswordRecovery(input.getString("email"));
                    else if("reset".equals(action))recoveryClient.recoverPassword(input.getString("email"),input.getString("code"),input.getString("password"));
                    else throw new IllegalArgumentException("Unknown recovery action.");
                    sendEventToDashboard("account_saved",action);
                } catch(Exception error) {sendEventToDashboard("account_error",error.getMessage());}
            });
        }
        @JavascriptInterface
        public void setLanguage(String language){getSharedPreferences("elmajd_settings",MODE_PRIVATE).edit().putString("language","en".equals(language)?"en":"fr").apply();}
        @JavascriptInterface
        public void phase5Action(String action, String input) {
            Intent service = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_PHASE5)
                .putExtra("operation",action).putExtra(CloudForegroundService.EXTRA_PAYLOAD,input);
            startService(service);
        }

        @JavascriptInterface
        public boolean hasSavedLogin() {
            return new CredentialStore(MainActivity.this).hasSavedCredentials();
        }

        @JavascriptInterface
        public String getSavedSupabaseEmail() {
            return new CredentialStore(MainActivity.this).savedSupabaseEmail();
        }

        @JavascriptInterface
        public void connect(
            String supabaseEmail,
            String supabasePassword,
            boolean remember
        ) {
            if (supabaseEmail == null || supabaseEmail.trim().isEmpty()
                || supabasePassword == null || supabasePassword.isEmpty()) {
                sendEventToDashboard("error", "Supabase email and password are required.");
                return;
            }
            startMonitoring(
                supabaseEmail.trim(),
                supabasePassword,
                remember
            );
        }

        @JavascriptInterface
        public void resumeSavedMonitoring() {
            if (new CredentialStore(MainActivity.this).hasSavedCredentials()) startSavedMonitoring();
        }

        @JavascriptInterface
        public void publish(String payload) {
            Intent service = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_PUBLISH)
                .putExtra(CloudForegroundService.EXTRA_PAYLOAD, payload);
            startService(service);
        }

        @JavascriptInterface
        public void publishProduction(String payload) {
            Intent service = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_PUBLISH_PRODUCTION)
                .putExtra(CloudForegroundService.EXTRA_PAYLOAD, payload);
            startService(service);
        }

        @JavascriptInterface
        public void deleteProduction(long productionId) {
            Intent service = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_DELETE_PRODUCTION)
                .putExtra(CloudForegroundService.EXTRA_PRODUCTION_ID, productionId);
            startService(service);
        }

        @JavascriptInterface
        public void saveConfiguration(int chickenCount) {
            Intent service = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_SAVE_CONFIGURATION)
                .putExtra(CloudForegroundService.EXTRA_CHICKEN_COUNT, chickenCount);
            startService(service);
        }

        @JavascriptInterface
        public String getHistory() {
            return "[]";
        }

        @JavascriptInterface
        public void requestCloudHistory() {
            Intent service = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_REQUEST_HISTORY);
            startService(service);
        }

        @JavascriptInterface
        public void exportProductionCsv(String csv, String filename) {
            if (csv == null || csv.length() > 1_000_000 || filename == null
                || !filename.matches("ElMAJD-production-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.csv")) return;
            runOnUiThread(() -> {
                if (pendingProductionCsv != null || isFinishing()) return;
                pendingProductionCsv = csv;
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("text/csv")
                    .putExtra(Intent.EXTRA_TITLE, filename);
                try {
                    startActivityForResult(save, SAVE_PRODUCTION_CSV);
                    sendEventToDashboard("csv_export_status", "Choose where to save the CSV file.");
                } catch (Exception error) {
                    pendingProductionCsv = null;
                    sendEventToDashboard("csv_export_status", "Could not save CSV. Please try again.");
                }
            });
        }

        @JavascriptInterface
        public void requestProductionHistory() {
            Intent service = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_REQUEST_PRODUCTION);
            startService(service);
        }

        @JavascriptInterface
        public void requestConfiguration() {
            Intent service = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_REQUEST_CONFIGURATION);
            startService(service);
        }

        @JavascriptInterface
        public void signOut() {
            PushRegistration.deactivate(MainActivity.this);
            new CredentialStore(MainActivity.this).clear();
            Intent stop = new Intent(MainActivity.this, CloudForegroundService.class)
                .setAction(CloudForegroundService.ACTION_STOP);
            startService(stop);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        dashboard.saveState(outState);
        super.onSaveInstanceState(outState);
    }

    @Override
    public void onBackPressed() {
        if (dashboard.canGoBack()) dashboard.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        accountExecutor.shutdown();
        if(dashboard!=null){dashboard.removeJavascriptInterface("ElMajdNative");dashboard.destroy();dashboard=null;}
        super.onDestroy();
    }
}
