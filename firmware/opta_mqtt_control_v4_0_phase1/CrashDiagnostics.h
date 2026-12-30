#pragma once
#include "DiagnosticRecord.h"

class CrashDiagnostics {
 public:
  // Call before network/expansion initialization. Never writes flash in a fault handler.
  static void begin();
  static void mountJournal();
  static void setBootId(const char* bootId);
  static void mark(Diagnostics::Phase phase);
  static void snapshot(uint32_t epoch);
  static void operationCompleted();
  static void connectionReset();
  // Appends an optional bounded diagnostics object to a complete telemetry JSON.
  // Reports are replayed cyclically once per minute; local copies are not deleted
  // on QoS-0 success. Supabase deduplicates by report_id.
  static bool appendTelemetry(char* payload, size_t capacity, uint32_t now);
  static void published(uint32_t now);
};
