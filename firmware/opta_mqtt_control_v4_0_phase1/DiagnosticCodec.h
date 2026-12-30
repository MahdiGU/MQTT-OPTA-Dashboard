#pragma once
#include "DiagnosticRecord.h"
#include <stdio.h>

namespace Diagnostics {
inline const char* phaseName(uint32_t phase) {
  static const char* names[] = {"boot", "io_begin", "flash_mount", "flash_write", "wifi",
    "mqtt", "mqtt_stop", "mqtt_connect", "mqtt_poll", "ntp", "sample", "publish",
    "expansion", "memory_stats", "idle"};
  return phase <= Idle ? names[phase] : "unknown";
}
inline const char* kindName(uint32_t kind) {
  return kind == MbedFatal ? "mbed_fatal" : kind == WatchdogReset ? "watchdog" : "connection_timeout";
}
inline bool appendJson(char* payload, size_t capacity, char* scratch, size_t scratchSize, const Record& current, const Record* report, bool flashReady, uint32_t watchdogMs) {
  if (!payload || !scratch || !scratchSize || !capacity) return false;
  const size_t length = strlen(payload);
  if (!length || length >= capacity || payload[length - 1] != '}') return false;
  // Caller provides scratch space to keep both heap and stack bounded.
  char* reportJson = scratch;
  int reportLength = 0;
  if (report) {
    reportLength = snprintf(reportJson, scratchSize,
      ",\"report\":{\"report_id\":\"%08lX-%08lX-%08lX\",\"kind\":\"%s\",\"firmware\":\"%s\","
      "\"up_ms\":%lu,\"phase\":\"%s\",\"epoch\":%lu,\"reset_flags\":%lu,"
      "\"error_status\":%lu,\"error_address\":%lu,\"error_value\":%lu,"
      "\"thread_id\":%lu,\"thread_entry\":%lu,\"stack_size\":%lu,\"stack_mem\":%lu,\"current_sp\":%lu,"
      "\"cfsr\":%lu,\"hfsr\":%lu,\"bfar\":%lu,\"mmfar\":%lu,"
      "\"heap_current\":%lu,\"heap_peak\":%lu,\"heap_reserved\":%lu,\"heap_failures\":%lu,"
      "\"stack_max\":%lu,\"stack_reserved\":%lu,\"stats_up_ms\":%lu}",
      (unsigned long)report->nonce, (unsigned long)report->upMs, (unsigned long)report->crc,
      kindName(report->kind), report->firmware, (unsigned long)report->upMs, phaseName(report->phase),
      (unsigned long)report->epoch, (unsigned long)report->resetFlags,
      (unsigned long)report->errorStatus, (unsigned long)report->errorAddress, (unsigned long)report->errorValue,
      (unsigned long)report->threadId, (unsigned long)report->threadEntry, (unsigned long)report->stackSize,
      (unsigned long)report->stackMem, (unsigned long)report->currentSp,
      (unsigned long)report->cfsr, (unsigned long)report->hfsr, (unsigned long)report->bfar, (unsigned long)report->mmfar,
      (unsigned long)report->heapCurrent, (unsigned long)report->heapPeak, (unsigned long)report->heapReserved,
      (unsigned long)report->heapFailures, (unsigned long)report->stackMax,
      (unsigned long)report->stackReserved, (unsigned long)report->statsUpMs);
    if (reportLength < 0 || size_t(reportLength) >= scratchSize) return false;
  } else reportJson[0] = '\0';
  const int written = snprintf(payload + length - 1, capacity - length + 1,
    ",\"diagnostics\":{\"version\":1,\"flash_ready\":%s,\"watchdog_ms\":%lu,"
    "\"heap_current\":%lu,\"heap_peak\":%lu,\"heap_reserved\":%lu,\"heap_failures\":%lu,"
    "\"stack_max\":%lu,\"stack_reserved\":%lu,\"stats_up_ms\":%lu%s}}",
    flashReady ? "true" : "false", (unsigned long)(watchdogMs),
    (unsigned long)current.heapCurrent, (unsigned long)current.heapPeak, (unsigned long)current.heapReserved,
    (unsigned long)current.heapFailures, (unsigned long)current.stackMax,
    (unsigned long)current.stackReserved, (unsigned long)current.statsUpMs, reportJson);
  if (written <= 0 || size_t(written) >= capacity - length + 1) {
    payload[length - 1] = '}'; payload[length] = '\0'; return false;
  }
  return true;
}
}
