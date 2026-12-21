package com.mahdi.poultrydashboard;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import org.json.JSONObject;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class CloudForegroundService extends Service {
    static final String ACTION_START = "com.mahdi.poultrydashboard.START_CLOUD_MONITORING";
    static final String ACTION_PHASE5 = "com.mahdi.poultrydashboard.PHASE5";
    static final String ACTION_STOP = "com.mahdi.poultrydashboard.STOP_CLOUD_MONITORING";
    static final String ACTION_PUBLISH = "com.mahdi.poultrydashboard.PUBLISH_COMMAND";
    static final String ACTION_PUBLISH_PRODUCTION = "com.mahdi.poultrydashboard.PUBLISH_PRODUCTION";
    static final String ACTION_DELETE_PRODUCTION = "com.mahdi.poultrydashboard.DELETE_PRODUCTION";
    static final String ACTION_SAVE_CONFIGURATION = "com.mahdi.poultrydashboard.SAVE_CONFIGURATION";
    static final String ACTION_REQUEST_HISTORY = "com.mahdi.poultrydashboard.REQUEST_HISTORY";
    static final String ACTION_REQUEST_PRODUCTION = "com.mahdi.poultrydashboard.REQUEST_PRODUCTION";
    static final String ACTION_REQUEST_CONFIGURATION = "com.mahdi.poultrydashboard.REQUEST_CONFIGURATION";
    static final String ACTION_EVENT = "com.mahdi.poultrydashboard.CLOUD_EVENT";
    static final String EXTRA_USERNAME = "username";
    static final String EXTRA_PASSWORD = "password";
    static final String EXTRA_REMEMBER = "remember";
    static final String EXTRA_PAYLOAD = "payload";
    static final String EXTRA_PRODUCTION_ID = "production_id";
    static final String EXTRA_CHICKEN_COUNT = "chicken_count";
    static final String EXTRA_EVENT_TYPE = "event_type";
    static final String EXTRA_EVENT_DATA = "event_data";

    private static final String MONITOR_CHANNEL = "cloud_monitoring";
    private static final String ALERT_CHANNEL = "temperature_alerts";
    private static final int MONITOR_NOTIFICATION_ID = 1201;
    private static final int TEMPERATURE_NOTIFICATION_ID = 3301;
    private static final long RECONCILE_INTERVAL_MS = 5L * 60L * 1000L;
    private static final long MAX_RECONNECT_DELAY_MS = 30_000L;
    private static final long REST_FALLBACK_INTERVAL_MS = 10_000L;
    private static final long STALE_AFTER_MS = 20_000L;
    private static final long ALERT_COOLDOWN_MS = 30L * 60L * 1000L;
    private static final long PRODUCTION_REFRESH_DEBOUNCE_MS = 350L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private final ExecutorService cloudExecutor = Executors.newSingleThreadExecutor();
    private CredentialStore credentialStore;
    private SharedPreferences statePreferences;
    private SupabaseClient supabaseClient;
    private SupabaseRealtimeClient realtimeClient;
    private CredentialStore.Credentials activeCredentials;
    private volatile boolean stopping;
    private volatile boolean signedIn;
    private volatile boolean realtimeConnected;
    private volatile boolean realtimeConnecting;
    private volatile boolean fallbackInProgress;
    private volatile long cloudAttempt;
    private boolean reconcileInProgress;
    private boolean hot;
    private String latestSignature = "";
    private long reconnectDelayMs = 1_000L;
    private long signInRetryDelayMs = 1_000L;

    @Override
    public void onCreate() {
        super.onCreate();
        credentialStore = new CredentialStore(this);
        statePreferences = getSharedPreferences("elmajd_runtime", MODE_PRIVATE);
        supabaseClient = new SupabaseClient();
        realtimeClient = new SupabaseRealtimeClient(new SupabaseRealtimeClient.Listener() {
            @Override
            public void onSubscribed() {
                realtimeConnected = true;
                realtimeConnecting = false;
                reconnectDelayMs = 1_000L;
                handler.removeCallbacks(reconnectRunnable);
                broadcast("connection", "online");
                broadcast("cloud_connection", "online");
                updateMonitorNotification("Live Supabase updates active");
                handler.removeCallbacks(restFallbackRunnable);
                scheduleReconcile(0L);
            }

            @Override
            public void onRecord(JSONObject record) {
                try {
                    handleLatest(SupabaseClient.payloadFromLatestRow(record));
                } catch (Exception error) {
                    broadcast("realtime_error", friendlyError(error));
                }
            }

            @Override
            public void onProductionChanged() {
                handler.removeCallbacks(productionRefreshRunnable);
                handler.postDelayed(productionRefreshRunnable, PRODUCTION_REFRESH_DEBOUNCE_MS);
            }

            @Override
            public void onError(String message) {
                broadcast("realtime_error", message);
            }

            @Override
            public void onDisconnected() {
                realtimeConnected = false;
                realtimeConnecting = false;
                if (!stopping && signedIn) {
                    broadcast("connection", "reconnecting");
                    updateMonitorNotification("Restoring live Supabase updates...");
                    scheduleRestFallback(0L);
                    scheduleReconnect();
                }
            }
        });
        createNotificationChannels();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? ACTION_START : intent.getAction();
        if (ACTION_STOP.equals(action)) {
            stopMonitoring();
            return START_NOT_STICKY;
        }
        if (ACTION_PHASE5.equals(action)) {
            phase5Action(intent.getStringExtra("operation"),intent.getStringExtra(EXTRA_PAYLOAD));
            return stickyMode();
        }
        if (ACTION_PUBLISH.equals(action)) {
            publish(intent == null ? null : intent.getStringExtra(EXTRA_PAYLOAD));
            return stickyMode();
        }
        if (ACTION_PUBLISH_PRODUCTION.equals(action)) {
            publishProduction(intent == null ? null : intent.getStringExtra(EXTRA_PAYLOAD));
            return stickyMode();
        }
        if (ACTION_DELETE_PRODUCTION.equals(action)) {
            deleteProduction(intent == null ? -1L : intent.getLongExtra(EXTRA_PRODUCTION_ID, -1L));
            return stickyMode();
        }
        if (ACTION_SAVE_CONFIGURATION.equals(action)) {
            saveConfiguration(intent == null ? -1 : intent.getIntExtra(EXTRA_CHICKEN_COUNT, -1));
            return stickyMode();
        }
        if (ACTION_REQUEST_HISTORY.equals(action)) {
            requestCloudHistory();
            return stickyMode();
        }
        if (ACTION_REQUEST_PRODUCTION.equals(action)) {
            requestProductionHistory();
            return stickyMode();
        }
        if (ACTION_REQUEST_CONFIGURATION.equals(action)) {
            requestConfiguration();
            return stickyMode();
        }

        startForeground(MONITOR_NOTIFICATION_ID, monitoringNotification("Connecting to Supabase..."));
        stopping = false;
        String email = intent == null ? null : intent.getStringExtra(EXTRA_USERNAME);
        String password = intent == null ? null : intent.getStringExtra(EXTRA_PASSWORD);
        boolean remember = intent != null && intent.getBooleanExtra(EXTRA_REMEMBER, false);
        boolean explicitLogin = email != null && password != null;
        if (explicitLogin) {
            activeCredentials = new CredentialStore.Credentials(email.trim(), password);
            if (remember) {
                try {
                    credentialStore.save(activeCredentials);
                    credentialStore.setMonitoringEnabled(true);
                } catch (Exception error) {
                    broadcast("error", "Could not securely save login: " + friendlyError(error));
                }
            } else {
                credentialStore.clear();
            }
        } else {
            activeCredentials = credentialStore.load();
        }

        if (activeCredentials == null
            || activeCredentials.supabaseEmail.isEmpty()
            || activeCredentials.supabasePassword.isEmpty()) {
            broadcast("error", "Supabase email and password are required.");
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (!signedIn || explicitLogin) connectCloud();
        else {
            broadcast("cloud_connection", "online");
            ensureRealtimeConnection();
            scheduleRestFallback(REST_FALLBACK_INTERVAL_MS);
            requestProductionHistory();
            requestConfiguration();
            scheduleReconcile(0L);
        }
        return stickyMode();
    }

    private int stickyMode() {
        return credentialStore.isMonitoringEnabled() ? START_STICKY : START_NOT_STICKY;
    }

    private void connectCloud() {
        long attempt = ++cloudAttempt;
        PushRegistration.deactivate(this);
        handler.removeCallbacks(reconcileRunnable);
        handler.removeCallbacks(reconnectRunnable);
        handler.removeCallbacks(signInRetryRunnable);
        handler.removeCallbacks(restFallbackRunnable);
        realtimeClient.disconnect();
        realtimeConnected = false;
        realtimeConnecting = false;
        signedIn = false;
        broadcast("connection", "connecting");
        broadcast("cloud_connection", "connecting");
        updateMonitorNotification("Connecting to Supabase...");
        CredentialStore.Credentials credentials = activeCredentials;
        cloudExecutor.execute(() -> {
            try {
                supabaseClient.signIn(credentials.supabaseEmail, credentials.supabasePassword);
            } catch (Exception error) {
                if (stopping || attempt != cloudAttempt) return;
                signedIn = false;
                broadcast("cloud_connection", "offline");
                broadcast("cloud_error", friendlyError(error));
                if (SupabaseClient.isTemporaryFailure(error)) {
                    broadcast("connection", "reconnecting");
                    updateMonitorNotification("Retrying Supabase sign-in...");
                    scheduleSignInRetry();
                } else {
                    broadcast("connection", "offline");
                    updateMonitorNotification("Supabase sign-in failed");
                }
                broadcast("realtime_error", "Supabase sign-in: " + friendlyError(error));
                return;
            }
            if (stopping || attempt != cloudAttempt) return;
            signedIn = true;
            signInRetryDelayMs = 1_000L;
            PushRegistration.activate(CloudForegroundService.this);
            try { syncPush(); }
            catch (Exception error) { broadcast("push_status", friendlyError(error)); }
            broadcast("cloud_connection", "online");
            broadcast("connection", "connecting");
            updateMonitorNotification("Starting live Supabase updates...");
            scheduleRestFallback(REST_FALLBACK_INTERVAL_MS);
            scheduleReconcile(0L);
            requestProductionHistory();
            requestConfiguration();
            try { openRealtimeConnection(); }
            catch (Exception error) {
                realtimeConnecting = false;
                broadcast("realtime_error", friendlyError(error));
                scheduleReconnect();
            }
        });
    }

    private void scheduleSignInRetry() {
        if (stopping || signedIn || activeCredentials == null) return;
        handler.removeCallbacks(signInRetryRunnable);
        handler.postDelayed(signInRetryRunnable, signInRetryDelayMs);
        signInRetryDelayMs = Math.min(MAX_RECONNECT_DELAY_MS, signInRetryDelayMs * 2L);
    }

    private final Runnable signInRetryRunnable = () -> {
        if (!stopping && !signedIn && activeCredentials != null) connectCloud();
    };

    private void scheduleRestFallback(long delayMs) {
        if (stopping || !signedIn) return;
        handler.removeCallbacks(restFallbackRunnable);
        handler.postDelayed(restFallbackRunnable, delayMs);
    }

    private final Runnable restFallbackRunnable = () -> {
        if (stopping || !signedIn || realtimeConnected) return;
        if (!fallbackInProgress) {
            fallbackInProgress = true;
            cloudExecutor.execute(() -> {
                try { handleLatest(supabaseClient.readLatest()); }
                catch (Exception error) { broadcast("realtime_error", "Latest reading unavailable: " + friendlyError(error)); }
                finally { fallbackInProgress = false; }
            });
        }
        scheduleRestFallback(REST_FALLBACK_INTERVAL_MS);
    };

    private void scheduleReconcile(long delayMs) {
        if (stopping || !signedIn) return;
        handler.removeCallbacks(reconcileRunnable);
        handler.postDelayed(reconcileRunnable, delayMs);
    }

    private final Runnable reconcileRunnable = () -> {
        if (stopping || !signedIn || reconcileInProgress) return;
        reconcileInProgress = true;
        cloudExecutor.execute(() -> {
            try {
                handleLatest(supabaseClient.readLatest());
                broadcast("production_history", supabaseClient.readProduction(90));
                broadcast("configuration", supabaseClient.readConfiguration());
                broadcast("phase5_data",supabaseClient.phase5Action("refresh",new JSONObject()));
                SupabaseClient.RealtimeSession session = supabaseClient.realtimeSession();
                realtimeClient.updateAccessToken(session.accessToken);
                syncPush();
            } catch (Exception error) {
                broadcast("realtime_error", "Cloud reconciliation failed: " + friendlyError(error));
                if (!realtimeConnected) {
                    broadcast("connection", "reconnecting");
                    scheduleReconnect();
                }
            } finally {
                reconcileInProgress = false;
                scheduleReconcile(RECONCILE_INTERVAL_MS);
            }
        });
    };

    private void ensureRealtimeConnection() {
        if (stopping || !signedIn || realtimeConnected || realtimeConnecting) return;
        realtimeConnecting = true;
        cloudExecutor.execute(() -> {
            try {
                openRealtimeConnection();
            } catch (Exception error) {
                realtimeConnecting = false;
                broadcast("realtime_error", friendlyError(error));
                scheduleReconnect();
            }
        });
    }

    private void openRealtimeConnection() throws Exception {
        if (stopping || !signedIn) return;
        realtimeConnecting = true;
        SupabaseClient.RealtimeSession session = supabaseClient.realtimeSession();
        realtimeClient.connect(session.accessToken, session.farmId);
    }

    private void scheduleReconnect() {
        if (stopping || !signedIn) return;
        handler.removeCallbacks(reconnectRunnable);
        handler.postDelayed(reconnectRunnable, reconnectDelayMs);
        reconnectDelayMs = Math.min(MAX_RECONNECT_DELAY_MS, reconnectDelayMs * 2L);
    }

    private final Runnable reconnectRunnable = this::ensureRealtimeConnection;

    private final Runnable productionRefreshRunnable = () -> {
        if (!stopping && signedIn) {
            requestProductionHistory();
            requestConfiguration();
            phase5Action("refresh","{}");
        }
    };

    private synchronized void handleLatest(String latest) throws Exception {
        JSONObject payload = new JSONObject(latest);
        if (payload.length() == 0) {
            broadcast("device_status", "No telemetry");
            return;
        }
        String receivedAt = payload.optString("captured_at", "");
        if (receivedAt.isEmpty() || "null".equals(receivedAt)) receivedAt=payload.optString("received_at", "");
        long ageMs = receivedAt.isEmpty()
            ? Long.MAX_VALUE
            : Math.max(0L, System.currentTimeMillis() - Instant.parse(receivedAt).toEpochMilli());
        String brokerStatus = payload.optString("mqtt_status", "unknown");
        String deviceStatus = ageMs > STALE_AFTER_MS ? "Delayed" : brokerStatus;
        broadcast("device_status", deviceStatus);
        broadcast("connection", ageMs > STALE_AFTER_MS ? "delayed" : "online");
        String signature = payload.optString("device_id") + ":" + payload.optLong("seq")
            + ":" + receivedAt;
        if (!signature.equals(latestSignature)) {
            latestSignature = signature;
            statePreferences.edit().putString("latest_payload", latest).apply();
            broadcast("telemetry", latest);
            // Power changeovers are the only enabled equipment alerts.
            getSystemService(NotificationManager.class).cancel(TEMPERATURE_NOTIFICATION_ID);
        }
    }

    private void publish(String payload) {
        if (payload == null || payload.trim().isEmpty()) {
            broadcast("publish_error", "Enter a command.");
            return;
        }
        if (!signedIn) {
            broadcast("publish_error", "Supabase is not connected.");
            return;
        }
        String command = payload.trim();
        cloudExecutor.execute(() -> {
            try {
                JSONObject response = new JSONObject(supabaseClient.sendCommand(command));
                broadcast("published", response.optString("payload", command));
            } catch (Exception error) {
                broadcast("publish_error", friendlyError(error));
            }
        });
    }

    private void publishProduction(String payload) {
        if (payload == null || payload.trim().isEmpty()) {
            broadcast("production_error", "Production data is empty.");
            return;
        }
        try {
            JSONObject input = new JSONObject(payload);
            String date = input.getString("date");
            LocalDate.parse(date);
            int stock = input.getInt("stock");
            int sortie = input.getInt("sortie");
            int mortality = input.getInt("mortality");
            if (stock < 0 || sortie < 0 || mortality < 0) {
                throw new IllegalArgumentException("Stock, sortie, and mortality cannot be negative.");
            }
            cloudExecutor.execute(() -> {
                try {
                    supabaseClient.saveProduction(input);
                    broadcast("production_saved", date);
                    requestProductionHistory();
                    requestConfiguration();
                } catch (Exception error) {
                    broadcast("production_error", friendlyError(error));
                }
            });
        } catch (Exception error) {
            broadcast("production_error", friendlyError(error));
        }
    }

    private void deleteProduction(long productionId) {
        if (productionId < 1L) {
            broadcast("production_delete_error", "Invalid production record.");
            return;
        }
        cloudExecutor.execute(() -> {
            try {
                supabaseClient.deleteProduction(productionId);
                broadcast("production_deleted", String.valueOf(productionId));
                requestProductionHistory();
                requestConfiguration();
            } catch (Exception error) {
                broadcast("production_delete_error", friendlyError(error));
            }
        });
    }

    private void saveConfiguration(int chickenCount) {
        if (chickenCount < 0) {
            broadcast("configuration_error", "The actual chicken count cannot be negative.");
            return;
        }
        cloudExecutor.execute(() -> {
            try {
                supabaseClient.saveConfiguration(chickenCount);
                broadcast("configuration_saved", String.valueOf(chickenCount));
                requestConfiguration();
            } catch (Exception error) {
                broadcast("configuration_error", friendlyError(error));
            }
        });
    }

    private void requestCloudHistory() {
        if (!signedIn) return;
        cloudExecutor.execute(() -> {
            try {
                broadcast("history", supabaseClient.readHistory(System.currentTimeMillis() - 43_200_000L));
            } catch (Exception error) {
                broadcast("history_error", friendlyError(error));
            }
        });
    }

    private void requestProductionHistory() {
        if (!signedIn) return;
        cloudExecutor.execute(() -> {
            try {
                broadcast("production_history", supabaseClient.readProduction(90));
            } catch (Exception error) {
                broadcast("production_history_error", friendlyError(error));
            }
        });
    }

    private void phase5Action(String action, String payload) {
        if ("password_change".equals(action)) {
            cloudExecutor.execute(() -> {
                try {
                    if(!signedIn||activeCredentials==null)throw new IllegalStateException("Cloud sign-in is required.");
                    JSONObject input=new JSONObject(payload);
                    String next=input.getString("password");
                    supabaseClient.changePassword(input.getString("current"),next);
                    activeCredentials=new CredentialStore.Credentials(activeCredentials.supabaseEmail,next);
                    try {
                        if(credentialStore.hasSavedCredentials())credentialStore.save(activeCredentials);
                        broadcast("account_saved","password_change");
                    } catch(Exception storageError) {
                        credentialStore.clear();
                        broadcast("account_saved","password_changed_unsaved");
                    }
                } catch(Exception error) {broadcast("account_error",friendlyError(error));}
            });
            return;
        }
        if (!signedIn) { broadcast("phase5_error","Cloud sign-in is required."); return; }
        if("push_sync".equals(action)){syncPush();return;}
        cloudExecutor.execute(() -> {
            try {
                String response=supabaseClient.phase5Action(action,new JSONObject(payload==null?"{}":payload));
                if("production_page".equals(action)||"production_preview".equals(action)){broadcast(action,response);return;}
                if("email_test".equals(action)) { broadcast("email_status","Test accepted by Gmail — check your inbox and spam folder");return; }
                if("push_test".equals(action)) { broadcast("push_status","Test accepted by Firebase — check the phone notification");return; }
                if (!"refresh".equals(action)) broadcast("phase5_saved",action);
                broadcast("phase5_data","refresh".equals(action)?response:supabaseClient.phase5Action("refresh",new JSONObject()));
                if ("edit".equals(action)||"flock_adjust".equals(action)) { requestProductionHistory(); requestConfiguration(); }
            } catch(Exception error) {
                if("production_page".equals(action)||"production_preview".equals(action)){
                    try {broadcast(action+"_error",new JSONObject().put("request_id",new JSONObject(payload).optString("request_id")).put("message",friendlyError(error)).toString());}
                    catch(Exception ignored){broadcast("phase5_error",friendlyError(error));}
                }else broadcast("email_test".equals(action)?"email_status":"push_test".equals(action)?"push_status":"phase5_error",friendlyError(error));
            }
        });
    }

    private void syncPush(){
        if(signedIn&&!stopping)PushRegistration.sync(this,supabaseClient,cloudExecutor,status->broadcast("push_status",status));
    }

    private void requestConfiguration() {
        if (!signedIn) return;
        cloudExecutor.execute(() -> {
            try {
                broadcast("configuration", supabaseClient.readConfiguration());
            } catch (Exception error) {
                broadcast("configuration_error", friendlyError(error));
            }
        });
    }

    private void handleTemperatureAlert(double temperature) {
        // The approved server policy takes over after successful registration.
        if(PushRegistration.ready(this))return;
        long now = System.currentTimeMillis();
        long lastAlert = statePreferences.getLong("last_temperature_alert", 0L);
        boolean isHot = temperature >= statePreferences.getFloat("critical_temperature",33.0f);
        if (isHot && (!hot || now - lastAlert >= ALERT_COOLDOWN_MS)) {
            showTemperatureNotification(temperature);
            statePreferences.edit().putLong("last_temperature_alert", now).apply();
        }
        hot = isHot;
    }

    private void stopMonitoring() {
        boolean unregister=signedIn;
        PushRegistration.deactivate(this);
        stopping = true;
        cloudAttempt++;
        signedIn = false;
        realtimeConnected = false;
        realtimeConnecting = false;
        handler.removeCallbacksAndMessages(null);
        realtimeClient.disconnect();
        credentialStore.setMonitoringEnabled(false);
        broadcast("cloud_connection", "offline");
        broadcast("connection", "stopped");
        stopForeground(STOP_FOREGROUND_REMOVE);
        if(unregister)cloudExecutor.execute(()->{try{supabaseClient.unregisterPush(PushRegistration.installation(this));}catch(Exception ignored){}finally{stopSelf();}});
        else stopSelf();
    }

    private void broadcast(String type, String data) {
        if ("phase5_data".equals(type)) {
            try {
                org.json.JSONArray settings=new JSONObject(data).optJSONArray("settings");
                if(settings!=null && settings.length()>0) statePreferences.edit()
                    .putFloat("critical_temperature",(float)settings.getJSONObject(0).getDouble("critical_c")).apply();
            } catch(Exception ignored) { /* Keep last known fallback threshold. */ }
        }
        if ("connection".equals(type)) {
            statePreferences.edit().putString("connection_state", data).apply();
        } else if ("cloud_connection".equals(type)) {
            statePreferences.edit().putString("cloud_connection_state", data).apply();
        } else if ("device_status".equals(type)) {
            statePreferences.edit().putString("device_status", data).apply();
        } else if ("production_history".equals(type)) {
            statePreferences.edit().putString("production_history", data).apply();
        } else if ("configuration".equals(type)) {
            statePreferences.edit().putString("configuration", data).apply();
        } else if ("push_status".equals(type)) {
            statePreferences.edit().putString("push_status", data).apply();
        }
        Intent event = new Intent(ACTION_EVENT)
            .setPackage(getPackageName())
            .putExtra(EXTRA_EVENT_TYPE, type)
            .putExtra(EXTRA_EVENT_DATA, data == null ? "" : data);
        sendBroadcast(event);
    }

    private void createNotificationChannels() {
        NotificationManager manager = getSystemService(NotificationManager.class);
        NotificationChannel monitor = new NotificationChannel(
            MONITOR_CHANNEL,
            LocalStrings.text(this,"Cloud monitoring"),
            NotificationManager.IMPORTANCE_LOW
        );
        monitor.setDescription(LocalStrings.text(this,"Keeps the Supabase dashboard synchronized in the background"));
        manager.createNotificationChannel(monitor);

        NotificationChannel alert = new NotificationChannel(
            ALERT_CHANNEL,
            LocalStrings.text(this,"Temperature alerts"),
            NotificationManager.IMPORTANCE_HIGH
        );
        alert.setDescription(LocalStrings.text(this,"Local fallback alerts at the last synchronized critical threshold"));
        manager.createNotificationChannel(alert);
    }

    private Notification monitoringNotification(String text) {
        Intent launch = new Intent(this, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent contentIntent = PendingIntent.getActivity(
            this, 0, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Intent stop = new Intent(this, CloudForegroundService.class).setAction(ACTION_STOP);
        PendingIntent stopIntent = PendingIntent.getService(
            this, 1, stop, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        return new Notification.Builder(this, MONITOR_CHANNEL)
            .setSmallIcon(android.R.drawable.stat_notify_sync)
            .setContentTitle(LocalStrings.text(this,"ElMajd cloud monitoring"))
            .setContentText(LocalStrings.text(this,text))
            .setContentIntent(contentIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .addAction(new Notification.Action.Builder(null, LocalStrings.text(this,"Stop monitoring"), stopIntent).build())
            .build();
    }

    private void updateMonitorNotification(String text) {
        getSystemService(NotificationManager.class).notify(
            MONITOR_NOTIFICATION_ID,
            monitoringNotification(text)
        );
    }

    private void showTemperatureNotification(double temperature) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        Intent launch = new Intent(this, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pendingIntent = PendingIntent.getActivity(
            this, 2, launch, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification notification = new Notification.Builder(this, ALERT_CHANNEL)
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle(LocalStrings.text(this,"High poultry-house temperature"))
            .setContentText(String.format(Locale.forLanguageTag(LocalStrings.language(this)),"fr".equals(LocalStrings.language(this))?"Température : %.1f °C (seuil : %.1f °C)":"Temperature is %.1f C (limit: %.1f C)", temperature,statePreferences.getFloat("critical_temperature",33.0f)))
            .setContentIntent(pendingIntent)
            .setAutoCancel(true)
            .setCategory(Notification.CATEGORY_ALARM)
            .build();
        getSystemService(NotificationManager.class).notify(TEMPERATURE_NOTIFICATION_ID, notification);
    }

    private static String friendlyError(Throwable error) {
        if (error == null) return "Unknown cloud error";
        String message = error.getMessage();
        return message == null || message.trim().isEmpty()
            ? error.getClass().getSimpleName()
            : message;
    }

    @Override
    public void onDestroy() {
        stopping = true;
        cloudAttempt++;
        signedIn = false;
        realtimeConnected = false;
        realtimeConnecting = false;
        handler.removeCallbacksAndMessages(null);
        realtimeClient.shutdown();
        cloudExecutor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
