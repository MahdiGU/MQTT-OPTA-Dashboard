package com.mahdi.poultrydashboard;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Instant;

final class SupabaseClient {
    static final String BASE_URL = "https://zlmaombpfdznambrgqiv.supabase.co";
    static final String PUBLISHABLE_KEY = "sb_publishable_qiP1Lnh1iQ32EUEFKxRCiA_F8XiQ1uj";
    private static final String FARM_SLUG = "elmajd-poultry";

    private String email;
    private String password;
    private String accessToken;
    private String refreshToken;
    private String userId;
    private String farmId;
    private long expiresAtMs;

    static boolean isTemporaryFailure(Exception error) {
        if (error instanceof CloudRequestException) {
            int status = ((CloudRequestException) error).status;
            return status == 408 || status == 429 || status >= 500;
        }
        return error instanceof IOException;
    }

    private static final class CloudRequestException extends IOException {
        final int status;

        CloudRequestException(int status, String message) {
            super(message);
            this.status = status;
        }
    }

    void signIn(String email, String password) throws Exception {
        this.email = email;
        this.password = password;
        JSONObject body = new JSONObject().put("email", email).put("password", password);
        applySession(new JSONObject(request(
            "POST",
            "/auth/v1/token?grant_type=password",
            body.toString(),
            null,
            null
        )));
        loadFarm();
    }

    void changePassword(String currentPassword, String newPassword) throws Exception {
        validatePassword(newPassword);
        // Verify the current password without replacing the monitoring session.
        JSONObject verified = new JSONObject(request("POST", "/auth/v1/token?grant_type=password",
            new JSONObject().put("email",email).put("password",currentPassword).toString(),null,null));
        String temporaryToken=verified.getString("access_token");
        try {
            if(!userId.equals(verified.getJSONObject("user").getString("id")))
                throw new IllegalStateException("Account verification failed.");
            request("PUT","/auth/v1/user",new JSONObject().put("password",newPassword).toString(),null,temporaryToken);
            password=newPassword;
        } finally {
            try { request("POST","/auth/v1/logout?scope=local",null,null,temporaryToken); } catch(Exception ignored) {}
        }
    }

    void requestPasswordRecovery(String recoveryEmail) throws Exception {
        request("POST","/functions/v1/account-recovery",new JSONObject().put("email",recoveryEmail).toString(),null,null);
    }

    void recoverPassword(String recoveryEmail, String code, String newPassword) throws Exception {
        validatePassword(newPassword);
        if(!code.matches("[0-9]{6,10}")) throw new IllegalArgumentException("Enter the code from the recovery email.");
        JSONObject session=new JSONObject(request("POST","/auth/v1/verify",new JSONObject()
            .put("email",recoveryEmail).put("token",code).put("type","recovery").toString(),null,null));
        String token=session.getString("access_token");
        try { request("PUT","/auth/v1/user",new JSONObject().put("password",newPassword).toString(),null,token); }
        finally { try { request("POST","/auth/v1/logout?scope=local",null,null,token); } catch(Exception ignored) {} }
    }

    private static void validatePassword(String value) {
        if(value==null||value.length()<12||value.length()>128)
            throw new IllegalArgumentException("Use a password with 12 to 128 characters.");
    }

    String readLatest() throws Exception {
        ensureSession();
        String path = "/rest/v1/device_latest?select=device_id,mqtt_status,received_at,captured_at,firmware_version,replay,buffer_pending,seq,up_s,rssi,volts,temp_c,sensor_fault,d0,d1,d2,d3,l0,l1,l2,l3,i2,i3,i4,i5,i6,i7,i8"
            + ",io_profile:raw_payload-%3Eio_profile,temperature_source:raw_payload-%3Etemperature_source,temperature_estimate:raw_payload-%3Etemperature_estimate,cistern_feedback:raw_payload-%3Ecistern_feedback,manual_silos:raw_payload-%3Emanual_silos,power_sources:raw_payload-%3Epower_sources,fan_feedback:raw_payload-%3Efan_feedback,cooling_pads:raw_payload-%3Ecooling_pads,feed_chains_mode:raw_payload-%3E%3Efeed_chains_mode"
            + ",feed_chains:raw_payload-%3Efeed_chains,feed_chains_received_at:raw_payload-%3E%3Efeed_chains_received_at"
            + "&farm_id=eq." + farmId + "&order=received_at.desc&limit=1";
        JSONArray rows = new JSONArray(request("GET", path, null, null, accessToken));
        if (rows.length() == 0) return "{}";
        return payloadFromLatestRow(rows.getJSONObject(0));
    }

    static String realtimeUrl() {
        return BASE_URL.replaceFirst("^https", "wss")
            + "/realtime/v1/websocket?apikey=" + PUBLISHABLE_KEY + "&vsn=1.0.0";
    }

    static String payloadFromLatestRow(JSONObject row) throws Exception {
        JSONObject rawPayload = row.optJSONObject("raw_payload");
        JSONObject feedSource = rawPayload == null ? row : rawPayload;
        return new JSONObject()
            .put("device_id", row.optString("device_id", "arduino-opta"))
            .put("mqtt_status", row.optString("mqtt_status", "unknown"))
            .put("received_at", row.optString("received_at", ""))
            .put("captured_at", row.opt("captured_at"))
            .put("firmware", row.opt("firmware_version"))
            .put("io_profile", feedSource.opt("io_profile"))
            .put("temperature_source", feedSource.opt("temperature_source"))
            .put("temperature_estimate", feedSource.opt("temperature_estimate"))
            .put("cistern_feedback", feedSource.opt("cistern_feedback"))
            .put("cistern_input_mode", hasCisternFeedback(feedSource)?"low_is_full":JSONObject.NULL)
            .put("cistern4", cisternFull(feedSource,3))
            .put("manual_silos", feedSource.opt("manual_silos"))
            .put("fan_feedback", feedSource.opt("fan_feedback"))
            .put("power_sources", feedSource.opt("power_sources"))
            .put("cooling_pads", feedSource.opt("cooling_pads"))
            .put("feed_chains_mode", feedSource.opt("feed_chains_mode"))
            .put("feed_chains", feedSource.opt("feed_chains"))
            .put("feed_chains_received_at", feedSource.opt("feed_chains_received_at"))
            .put("replay", row.optBoolean("replay"))
            .put("seq", row.optLong("seq"))
            .put("up_s", row.optLong("up_s"))
            .put("rssi", row.optInt("rssi"))
            .put("outputs", new JSONObject()
                .put("D0", bit(row, "d0"))
                .put("D1", bit(row, "d1"))
                .put("D2", bit(row, "d2"))
                .put("D3", bit(row, "d3")))
            .put("leds", new JSONObject()
                .put("L0", bit(row, "l0"))
                .put("L1", bit(row, "l1"))
                .put("L2", bit(row, "l2"))
                .put("L3", bit(row, "l3")))
            .put("i1", new JSONObject()
                .put("volts", row.opt("volts"))
                .put("temp_c", row.opt("temp_c"))
                .put("fault", bit(row, "sensor_fault")))
            .put("inputs", new JSONObject()
                .put("I2", hasCisternFeedback(feedSource)?cisternFull(feedSource,0):historyBit(row,"i2"))
                .put("I3", hasCisternFeedback(feedSource)?cisternFull(feedSource,1):historyBit(row,"i3"))
                .put("I4", hasCisternFeedback(feedSource)?cisternFull(feedSource,2):historyBit(row,"i4"))
                .put("I5", bit(row, "i5"))
                .put("I6", bit(row, "i6"))
                .put("I7", bit(row, "i7"))
                .put("I8", bit(row, "i8"))
                .put("C4", cisternFull(feedSource,3)))
            .toString();
    }

    RealtimeSession realtimeSession() throws Exception {
        ensureSession();
        return new RealtimeSession(accessToken, farmId, expiresAtMs);
    }

    String sendCommand(String payload) throws Exception {
        ensureSession();
        return request(
            "POST",
            "/functions/v1/send-mqtt-command",
            new JSONObject().put("payload", payload).toString(),
            null,
            accessToken
        );
    }

    void saveProduction(JSONObject input) throws Exception {
        ensureSession();
        request(
            "POST",
            "/rest/v1/rpc/record_daily_production",
            new JSONObject()
                .put("target_farm", farmId)
                .put("target_date", input.getString("date"))
                .put("stock_count", wholeNumber(input,"stock"))
                .put("sortie_count", wholeNumber(input,"sortie"))
                .put("mortality_count", wholeNumber(input,"mortality"))
                .toString(),
            null,
            accessToken
        );
    }

    void deleteProduction(long productionId) throws Exception {
        ensureSession();
        request(
            "POST",
            "/rest/v1/rpc/delete_daily_production",
            new JSONObject()
                .put("target_farm", farmId)
                .put("production_id", productionId)
                .toString(),
            null,
            accessToken
        );
    }

    void saveConfiguration(int chickenCount) throws Exception {
        ensureSession();
        JSONObject configuration = new JSONObject().put("target_farm",farmId)
            .put("target_date",java.time.LocalDate.now(java.time.ZoneOffset.ofHours(1)).toString())
            .put("target_count",chickenCount).put("adjustment_category",new JSONObject(readConfiguration()).has("chicken_count")?"correction":"initial")
            .put("adjustment_note","Count entered through the native configuration action.").put("request_key",java.util.UUID.randomUUID().toString());
        request(
            "POST",
            "/rest/v1/rpc/record_flock_adjustment",
            configuration.toString(),
            null,
            accessToken
        );
    }

    String readConfiguration() throws Exception {
        ensureSession();
        String response = request(
            "GET",
            "/rest/v1/flock_settings?select=chicken_count,updated_at&farm_id=eq." + farmId + "&limit=1",
            null,
            null,
            accessToken
        );
        JSONArray rows = new JSONArray(response);
        return rows.length() == 0 ? "{}" : rows.getJSONObject(0).toString();
    }

    String readHistory(long sinceMs) throws Exception {
        ensureSession();
        String since = URLEncoder.encode(Instant.ofEpochMilli(sinceMs).toString(), StandardCharsets.UTF_8);
        String path = "/rest/v1/telemetry_five_minute?select=bucket_start,last_recorded_at,temp_last,i2_last,i3_last,i4_last,i5_last,i6_last,i7_last,equipment_last"
            + "&farm_id=eq." + farmId + "&bucket_start=gte." + since + "&order=bucket_start.asc&limit=1000";
        JSONArray rows = new JSONArray(request("GET", path, null, null, accessToken));
        return payloadFromHistoryRows(rows).toString();
    }

    static JSONArray payloadFromHistoryRows(JSONArray rows) throws Exception {
        JSONArray result = new JSONArray();
        for (int index = 0; index < rows.length(); index++) {
            JSONObject row = rows.getJSONObject(index);
            result.put(new JSONObject()
                .put("t", Instant.parse(row.isNull("last_recorded_at")?row.getString("bucket_start"):row.getString("last_recorded_at")).toEpochMilli())
                .put("temp", row.opt("temp_last"))
                .put("I2", hasCisternFeedback(row.optJSONObject("equipment_last"))?cisternFull(row.optJSONObject("equipment_last"),0):historyBit(row,"i2_last"))
                .put("I3", hasCisternFeedback(row.optJSONObject("equipment_last"))?cisternFull(row.optJSONObject("equipment_last"),1):historyBit(row,"i3_last"))
                .put("I4", hasCisternFeedback(row.optJSONObject("equipment_last"))?cisternFull(row.optJSONObject("equipment_last"),2):historyBit(row,"i4_last"))
                .put("I5", historyBit(row,"i5_last"))
                .put("I6", historyBit(row,"i6_last"))
                .put("I7", historyBit(row,"i7_last"))
                .put("C4", cisternFull(row.optJSONObject("equipment_last"),3))
                .put("P1", feedbackBit(row.optJSONObject("equipment_last"),"cooling_pads",0,3))
                .put("P2", feedbackBit(row.optJSONObject("equipment_last"),"cooling_pads",1,3)));
            JSONObject point = result.getJSONObject(result.length()-1);
            for(int fan=0;fan<8;fan++) point.put("V"+(fan+1),feedbackBit(row.optJSONObject("equipment_last"),"fan_feedback",(row.optJSONObject("equipment_last")!=null&&row.optJSONObject("equipment_last").optString("io_profile").startsWith("field-io-v"))?fan:Math.min(fan,6),255));
            for(int chain=0;chain<16;chain++) point.put("F"+(chain+1),feedHistoryBit(row.optJSONObject("equipment_last"),chain));
        }
        return result;
    }

    String readProduction(int limit) throws Exception {
        ensureSession();
        String path = "/rest/v1/daily_production?select=id,production_date,stock,sortie,eggs,mortality,production_rate,chicken_count,cartons_used,updated_at"
            + "&farm_id=eq." + farmId + "&order=production_date.desc&limit=" + limit;
        return request("GET", path, null, null, accessToken);
    }

    private String readProductionPage(JSONObject input) throws Exception {
        String before=input.optString("before","");
        if(!before.isEmpty())java.time.LocalDate.parse(before);
        String path="/rest/v1/daily_production?select=id,production_date,stock,sortie,eggs,mortality,production_rate,chicken_count,cartons_used,updated_at"
            +"&farm_id=eq."+farmId+"&order=production_date.desc&limit=31";
        if(!before.isEmpty())path+="&production_date=lt."+URLEncoder.encode(before,StandardCharsets.UTF_8);
        JSONArray fetched=new JSONArray(request("GET",path,null,null,accessToken)),rows=new JSONArray();
        for(int i=0;i<Math.min(30,fetched.length());i++)rows.put(fetched.get(i));
        return new JSONObject().put("rows",rows).put("has_more",fetched.length()>30)
            .put("request_id",input.optString("request_id")).toString();
    }

    private static int wholeNumber(JSONObject input,String name) throws Exception {
        Object raw=input.get(name);
        if(!(raw instanceof Number))throw new IllegalArgumentException("Enter valid whole numbers between 0 and 2147483647.");
        try {
            int value=new java.math.BigDecimal(raw.toString()).intValueExact();
            if(value<0)throw new ArithmeticException();return value;
        } catch(ArithmeticException error) {throw new IllegalArgumentException("Enter valid whole numbers between 0 and 2147483647.");}
    }

    private static int bit(JSONObject row, String key) {
        return row.optBoolean(key, false) ? 1 : 0;
    }

    private static boolean hasFourCisterns(JSONObject source) {
        return source != null && ("field-io-v3".equals(source.optString("io_profile")) || "field-io-v4".equals(source.optString("io_profile")));
    }

    private static boolean hasCisternFeedback(JSONObject source) {
        return hasFourCisterns(source) || (source != null && "field-io-v2".equals(source.optString("io_profile")));
    }

    private static Object feedHistoryBit(JSONObject source, int index) {
        if (source == null) return JSONObject.NULL;
        boolean shared=source.optString("io_profile").matches("field-io-v[1-4]") || "shared_levels".equals(source.optString("feed_chains_mode"));
        boolean simulated="simulation".equals(source.optString("feed_chains_mode"));
        if (!shared && (!simulated || index%4==3)) return JSONObject.NULL;
        return feedbackBit(source,"feed_chains",shared?index:(index/4)*3+index%4,shared?65535:4095);
    }

    /** Stored feedback is the electrical level; UI/history use 1=full, 0=empty. */
    private static Object cisternFull(JSONObject source, int index) {
        if (!hasCisternFeedback(source) || (index == 3 && !hasFourCisterns(source))) return JSONObject.NULL;
        Object signal = feedbackBit(source,"cistern_feedback",index,hasFourCisterns(source)?15:7);
        return signal == JSONObject.NULL ? JSONObject.NULL : 1 - ((Number)signal).intValue();
    }

    private static Object feedbackBit(JSONObject source, String key, int bit, int max) {
        Object value = source == null ? null : source.opt(key);
        if (!(value instanceof Number)) return JSONObject.NULL;
        double number = ((Number)value).doubleValue();
        if (!Double.isFinite(number) || number < 0 || number > max || number != Math.floor(number)) return JSONObject.NULL;
        return (((int)number) >> bit) & 1;
    }

    private static Object historyBit(JSONObject row, String key) {
        return row.isNull(key) ? JSONObject.NULL : (row.optBoolean(key) ? 1 : 0);
    }

    String phase5Action(String action, JSONObject input) throws Exception {
        ensureSession();
        JSONObject body = new JSONObject().put("target_farm",farmId);
        String rpc;
        switch (action) {
            case "flock_adjust":
                rpc="record_flock_adjustment";
                body.put("target_date",input.getString("date")).put("target_count",wholeNumber(input,"count"))
                    .put("adjustment_category",input.getString("category")).put("adjustment_note",input.optString("note"))
                    .put("request_key",input.getString("request_id"));
                break;
            case "production_page": return readProductionPage(input);
            case "production_preview": {
                body.put("target_date",input.getString("date")).put("stock_count",wholeNumber(input,"stock"))
                    .put("sortie_count",wholeNumber(input,"sortie")).put("mortality_count",wholeNumber(input,"mortality"))
                    .put("production_id",input.has("id")?input.getLong("id"):JSONObject.NULL);
                JSONObject result=new JSONObject(request("POST","/rest/v1/rpc/preview_daily_production",body.toString(),null,accessToken));
                return result.put("request_id",input.optString("request_id")).toString();
            }
            case "email_test":
                return request("POST","/functions/v1/dispatch-alarms",new JSONObject().put("action","test_email").toString(),null,accessToken);
            case "push_test":
                return request("POST","/functions/v1/dispatch-alarms",new JSONObject().put("action","test").toString(),null,accessToken);
            case "refresh": {
                JSONArray membership = new JSONArray(request("GET","/rest/v1/farm_members?select=role&farm_id=eq."+farmId+"&user_id=eq."+userId,null,null,accessToken));
                JSONArray houses = new JSONArray(request("GET","/rest/v1/poultry_houses?select=id&farm_id=eq."+farmId+"&order=slug&limit=1",null,null,accessToken));
                String house = houses.length()>0 ? houses.getJSONObject(0).getString("id") : "";
                return new JSONObject()
                    .put("channels",new JSONObject(request("POST","/rest/v1/rpc/notification_channels_status",body.toString(),null,accessToken)))
                    .put("flock_adjustments",new JSONArray(request("GET","/rest/v1/flock_adjustments?select=id,effective_date,category,delta,previous_count,new_count,note&farm_id=eq."+farmId+"&order=created_at.desc&limit=50",null,null,accessToken)))
                    .put("role",membership.length()>0?membership.getJSONObject(0).getString("role"):"viewer")
                    .put("house_id",house)
                    .put("settings",new JSONArray(request("GET","/rest/v1/alarm_settings?select=house_id,warning_c,critical_c,fan_first_threshold_c,silo1_full,silo2_full,enabled_alerts,silo_capacity_kg,feed_g_per_bird,feed_draw_policy&house_id=eq."+house,null,null,accessToken)))
                    .put("feed_inventory",new JSONObject(request("POST","/rest/v1/rpc/read_feed_inventory",new JSONObject().put("target_house",house).toString(),null,accessToken)))
                    .put("cartons",new JSONArray(request("GET","/rest/v1/carton_balance?select=received,consumed,balance,reference_date,shortfall&farm_id=eq."+farmId,null,null,accessToken)))
                    .put("receipts",new JSONArray(request("GET","/rest/v1/carton_receipts?select=id,receipt_date,quantity,note&farm_id=eq."+farmId+"&order=created_at.desc&limit=100",null,null,accessToken)))
                    .put("alarms",new JSONArray(request("GET","/rest/v1/alarm_events?select=id,code,severity,activated_at,resolved_at,acknowledged_at&farm_id=eq."+farmId+"&order=resolved_at.desc.nullsfirst,activated_at.desc&limit=100",null,null,accessToken)))
                    .toString();
            }
            case "edit":
                rpc="edit_daily_production";
                body.put("production_id",input.getLong("id")).put("stock_count",wholeNumber(input,"stock"))
                    .put("sortie_count",wholeNumber(input,"sortie")).put("mortality_count",wholeNumber(input,"mortality"));
                break;
            case "receipt":
                rpc="record_carton_receipt";
                body.put("target_date",input.getString("date")).put("carton_count",wholeNumber(input,"quantity"))
                    .put("receipt_note",input.optString("note")).put("request_key",input.getString("request_id"));
                break;
            case "ack":
                rpc="acknowledge_alarm";
                body=new JSONObject().put("target_event",input.getString("id"));
                break;
            case "receipt_edit":
                rpc="edit_carton_receipt";
                body.put("receipt_id",input.getString("id")).put("target_date",input.getString("date"))
                    .put("carton_count",wholeNumber(input,"quantity")).put("receipt_note",input.optString("note"));
                break;
            case "receipt_delete":
                rpc="delete_carton_receipt";
                body.put("receipt_id",input.getString("id"));
                break;
            case "feed_delivery_combined":
                rpc="record_combined_feed_delivery";
                body=new JSONObject().put("target_house",input.getString("house_id"))
                    .put("delivered_kg",input.getDouble("delivered_kg")).put("request_key",input.getString("request_id"));
                break;
            case "feed_delivery":
                rpc="record_feed_delivery";
                body=new JSONObject().put("target_house",input.getString("house_id")).put("silo_number",input.getInt("silo"))
                    .put("delivered_kg",input.getDouble("delivered_kg")).put("request_key",input.getString("request_id"));
                break;
            case "feed_reference":
                rpc="record_feed_reference";
                body=new JSONObject().put("target_house",input.getString("house_id")).put("silo_number",input.getInt("silo"))
                    .put("make_full",input.getBoolean("full")).put("request_key",input.getString("request_id"));
                break;
            case "monitoring":
                rpc="configure_monitoring";
                body=new JSONObject().put("target_house",input.getString("house_id"))
                    .put("first_threshold",input.getDouble("first_threshold"))
                    .put("silo1",input.opt("silo1")).put("silo2",input.opt("silo2"));
                break;
            case "thresholds":
                rpc="configure_alarm_temperature";
                body=new JSONObject().put("target_house",input.getString("house_id"))
                    .put("warning",input.getDouble("warning")).put("critical",input.getDouble("critical"));
                break;
            default: throw new IllegalArgumentException("Unknown application operation.");
        }
        return request("POST","/rest/v1/rpc/"+rpc,body.toString(),null,accessToken);
    }

    void registerPush(String installation,String token,boolean enabled,String language) throws Exception {
        ensureSession();
        request("POST","/rest/v1/rpc/register_push_device",new JSONObject().put("target_farm",farmId)
            .put("installation",installation).put("device_token",token).put("notifications_enabled",enabled).put("preferred_language",language).toString(),null,accessToken);
    }
    void unregisterPush(String installation) throws Exception {
        ensureSession();request("POST","/rest/v1/rpc/unregister_push_device",new JSONObject().put("installation",installation).toString(),null,accessToken);
    }
    String pushUserId(){return userId;}

    static final class RealtimeSession {
        final String accessToken;
        final String farmId;
        final long expiresAtMs;

        private RealtimeSession(String accessToken, String farmId, long expiresAtMs) {
            this.accessToken = accessToken;
            this.farmId = farmId;
            this.expiresAtMs = expiresAtMs;
        }
    }

    private void ensureSession() throws Exception {
        if (email == null || password == null) throw new IllegalStateException("Cloud login is not available.");
        if (accessToken == null) {
            signIn(email, password);
            return;
        }
        if (System.currentTimeMillis() < expiresAtMs - 5L * 60L * 1000L) return;
        if (refreshToken == null) {
            signIn(email, password);
            return;
        }
        try {
            JSONObject body = new JSONObject().put("refresh_token", refreshToken);
            applySession(new JSONObject(request(
                "POST",
                "/auth/v1/token?grant_type=refresh_token",
                body.toString(),
                null,
                null
            )));
        } catch (Exception refreshError) {
            if (isTemporaryFailure(refreshError)
                && System.currentTimeMillis() < expiresAtMs - 30_000L) {
                return;
            }
            signIn(email, password);
        }
    }

    private void applySession(JSONObject response) throws Exception {
        accessToken = response.getString("access_token");
        refreshToken = response.optString("refresh_token", null);
        userId = response.getJSONObject("user").getString("id");
        long expiresIn = response.optLong("expires_in", 3600L);
        expiresAtMs = System.currentTimeMillis() + expiresIn * 1000L;
    }

    private void loadFarm() throws Exception {
        String path = "/rest/v1/farms?select=id,name,slug&slug=eq." + FARM_SLUG + "&limit=1";
        JSONArray farms = new JSONArray(request("GET", path, null, null, accessToken));
        if (farms.length() == 0) {
            throw new IllegalStateException("This account is not assigned to the ElMajd farm.");
        }
        farmId = farms.getJSONObject(0).getString("id");
    }

    private String request(
        String method,
        String path,
        String body,
        String prefer,
        String bearerToken
    ) throws Exception {
        HttpURLConnection connection = (HttpURLConnection) URI.create(BASE_URL + path).toURL().openConnection();
        connection.setRequestMethod(method);
        connection.setConnectTimeout(12_000);
        connection.setReadTimeout(20_000);
        connection.setRequestProperty("apikey", PUBLISHABLE_KEY);
        connection.setRequestProperty("Accept", "application/json");
        if (bearerToken != null) connection.setRequestProperty("Authorization", "Bearer " + bearerToken);
        if (prefer != null) connection.setRequestProperty("Prefer", prefer);
        if (body != null) {
            connection.setDoOutput(true);
            connection.setRequestProperty("Content-Type", "application/json");
            try (OutputStream output = connection.getOutputStream()) {
                output.write(body.getBytes(StandardCharsets.UTF_8));
            }
        }
        int status = connection.getResponseCode();
        InputStream stream = status >= 200 && status < 300
            ? connection.getInputStream()
            : connection.getErrorStream();
        String response = readAll(stream);
        connection.disconnect();
        if (status < 200 || status >= 300) {
            String message = response;
            try {
                JSONObject error = new JSONObject(response);
                message = error.optString("msg", error.optString("message", error.optString("error_description", error.optString("error",response))));
            } catch (Exception ignored) {
                // Keep the server response as the diagnostic message.
            }
            throw new CloudRequestException(status, "Cloud request failed (" + status + "): " + message);
        }
        return response == null || response.isEmpty() ? "{}" : response;
    }

    private static String readAll(InputStream stream) throws Exception {
        if (stream == null) return "";
        StringBuilder result = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) result.append(line);
        }
        return result.toString();
    }
}
