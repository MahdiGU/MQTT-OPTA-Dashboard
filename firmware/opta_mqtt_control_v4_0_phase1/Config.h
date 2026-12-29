#pragma once

#include <Arduino.h>

namespace Config {

constexpr char FIRMWARE_VERSION[] = "4.7.0-connection-recovery";
constexpr uint16_t TELEMETRY_SCHEMA = 2;
constexpr uint8_t FEEDBACK_EXPANSION_SLOT = 0;
constexpr uint8_t EXPANSION_DIGITAL_INPUT_COUNT = 16;
// Zero-based expansion terminals for V1..V8; V2/V5 share I7.
constexpr uint8_t FAN_INPUTS[8] = {1, 6, 3, 0, 6, 4, 5, 2};
constexpr uint8_t PAD_INPUTS[2] = {8, 7}; // left I9, right I8
constexpr uint8_t CISTERN_INPUTS[4] = {9, 9, 9, 10}; // C1/C2/C3 shared I10; C4 I11

// Public/scoped device identity. Adjust only when commissioning a different controller.
constexpr char FARM_ID[] = "elmajd-poultry";
constexpr char HOUSE_ID[] = "house-01";
constexpr char DEVICE_ID[] = "opta-control-01";

// Secrets are placeholders in Git. Populate a private working copy before upload.
constexpr char WIFI_SSID[] = "CHANGE_ME";
constexpr char WIFI_PASSWORD[] = "CHANGE_ME";
constexpr char MQTT_HOST[] = "CHANGE_ME";
constexpr uint16_t MQTT_PORT = 8883;
constexpr char MQTT_USERNAME[] = "CHANGE_ME";
constexpr char MQTT_PASSWORD[] = "CHANGE_ME";
constexpr char MQTT_CLIENT_ID[] = "opta-control-01";

constexpr char TOPIC_TELEMETRY[] = "opta/outputs";
constexpr char TOPIC_STATUS[] = "opta/status";
constexpr char TOPIC_COMMAND[] = "opta/cmd";

constexpr uint32_t SAMPLE_INTERVAL_MS = 5000;
constexpr uint32_t WIFI_RETRY_MS = 20000;
constexpr uint32_t MQTT_RETRY_MS = 5000;
constexpr uint32_t CONNECTION_RESET_MS = 10UL * 60UL * 1000UL;
static_assert(CONNECTION_RESET_MS > 0 && CONNECTION_RESET_MS < 0x80000000UL,
              "Connection reset delay must be positive and rollover-safe");
constexpr uint32_t MQTT_KEEPALIVE_S = 60;
constexpr uint32_t NTP_RETRY_MS = 60000;
constexpr uint32_t NTP_RESYNC_MS = 6UL * 60UL * 60UL * 1000UL;
constexpr char NTP_SERVER[] = "pool.ntp.org";
constexpr bool NTP_DIAGNOSTICS = true;

// Ten minutes at the five-second sample interval. Oldest-first drop on overflow.
constexpr size_t TELEMETRY_BUFFER_CAPACITY = 120;
constexpr size_t MQTT_PAYLOAD_CAPACITY = 896;

// Temperature is inferred in Supabase from seven fan stages; no ADC sampling.

}  // namespace Config
