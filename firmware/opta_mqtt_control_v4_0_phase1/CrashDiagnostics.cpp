#include "CrashDiagnostics.h"
#include "DiagnosticCodec.h"
#include "Config.h"
#include <Arduino.h>
#include <mbed.h>
#include <platform/mbed_error.h>
#include <platform/mbed_stats.h>
#include <platform/mbed_retarget.h>
#include <BlockDevice.h>
#include <MBRBlockDevice.h>
#include <LittleFileSystem.h>
#include <FATFileSystem.h>
#include <errno.h>
#include <stdio.h>
#include <sys/stat.h>

using namespace Diagnostics;
namespace {
// Linker NOLOAD section is outside .bss. No constructors/initializers here.
__attribute__((section(".keep.uninitialized"), used)) Record retainedHeartbeat[2];
__attribute__((section(".keep.uninitialized"), used)) Record retainedFault;
Record current{}, pending{};
Journal journal{}, candidate{}, verifyBank{};
bool pendingValid = false, flashReady = false, watchdogReady = false;
bool diagnosticsPrepared = false, lastPublishValid = false;
unsigned heartbeatSlot = 0, activeBank = 0, reportCursor = 0;
uint32_t lastSnapshot = 0, lastPublish = 0, watchdogMs = 0;
const char* journalPaths[2] = {nullptr, nullptr};

void flushRecord(Record& record) {
  // Cortex-M7 write-back cache must reach SRAM before reset.
  if (SCB->CCR & SCB_CCR_DC_Msk)
    SCB_CleanDCache_by_Addr(reinterpret_cast<uint32_t*>(&record), sizeof(record));
  __DSB();
}
void saveRetained(Record& destination, const Record& value) {
  destination = value;
  flushRecord(destination);
}
void clearFault() {
  retainedFault.magic = 0;
  flushRecord(retainedFault);
}
void log(const char* text) { if (Serial) Serial.println(text); }
bool readBank(const char* path, Journal& value) {
  FILE* file = fopen(path, "rb");
  if (!file) return false;
  const bool complete = fread(&value, 1, sizeof(value), file) == sizeof(value)
      && fgetc(file) == EOF && !ferror(file);
  const bool closed = fclose(file) == 0;
  return complete && closed && valid(value);
}
bool storePending() {
  if (!pendingValid || !flashReady) return false;
  candidate = journal;
  if (!append(candidate, pending)) {
    // It may already be committed if power failed before clearing retained RAM.
    for (size_t i = 0; i < journal.count; ++i) {
      if (sameReport(journal.reports[i], pending)) {
        pendingValid = false; clearFault(); return true;
      }
    }
    return false;
  }
  CrashDiagnostics::mark(FlashWrite);
  const unsigned bank = activeBank ^ 1u;
  FILE* file = fopen(journalPaths[bank], "wb");
  if (!file) return false;
  bool okay = fwrite(&candidate, 1, sizeof(candidate), file) == sizeof(candidate);
  okay = fflush(file) == 0 && okay;
  okay = fsync(fileno(file)) == 0 && okay;
  okay = fclose(file) == 0 && okay;
  if (!okay || !readBank(journalPaths[bank], verifyBank)
      || memcmp(&candidate, &verifyBank, sizeof(candidate))) return false;
  journal = candidate; activeBank = bank;
  pendingValid = false;
  clearFault(); // Only after read-back verification of a durable bank.
  log("Diagnostics: crash report saved in local journal");
  return true;
}

}

// No Serial, networking, filesystem, heap allocation or RTOS/statistics calls here.
// Stack/memory corruption can still prevent this hook from executing successfully.
extern "C" void mbed_error_hook(const mbed_error_ctx* context) {
  // The pinned core also invokes this hook for nonfatal mbed_warning(). Its
  // in-progress accessor is a lock-free flag read; warnings must not occupy
  // the pending crash slot and hide a later fatal error.
  if (!mbed_get_error_in_progress()) return;
  // Preserve an earlier uncommitted incident if startup/storage fails again.
  if (valid(retainedFault) && retainedFault.kind != Heartbeat) return;
  static Record fault;
  const Record* heartbeat = latest(retainedHeartbeat[0], retainedHeartbeat[1]);
  if (heartbeat) fault = *heartbeat;
  else {
    memset(&fault, 0, sizeof(fault));
    memcpy(fault.firmware, Config::FIRMWARE_VERSION, sizeof(Config::FIRMWARE_VERSION));
  }
  fault.kind = MbedFatal;
  fault.cfsr = SCB->CFSR; fault.hfsr = SCB->HFSR;
  fault.bfar = SCB->BFAR; fault.mmfar = SCB->MMFAR;
  if (context) {
    fault.errorStatus = static_cast<uint32_t>(context->error_status);
    fault.errorAddress = context->error_address; fault.errorValue = context->error_value;
    fault.threadId = context->thread_id; fault.threadEntry = context->thread_entry_address;
    fault.stackSize = context->thread_stack_size; fault.stackMem = context->thread_stack_mem;
    fault.currentSp = context->thread_current_sp;
  }
  seal(fault); saveRetained(retainedFault, fault);
  // Leave Mbed's error handling intact; the already-running IWDG performs reset.
}

void CrashDiagnostics::begin() {
  const uint32_t flags = RCC->RSR;
  const bool watchdogReset = __HAL_RCC_GET_FLAG(RCC_FLAG_IWDG1RST)
      || __HAL_RCC_GET_FLAG(RCC_FLAG_IWDG2RST);
  const Record* old = latest(retainedHeartbeat[0], retainedHeartbeat[1]);
  if (valid(retainedFault) && retainedFault.kind != Heartbeat) {
    pending = retainedFault; pendingValid = true;
  } else if (watchdogReset && old) {
    pending = *old; pending.kind = WatchdogReset; pending.resetFlags = flags;
    seal(pending); saveRetained(retainedFault, pending); pendingValid = true;
  }
  __HAL_RCC_CLEAR_RESET_FLAGS();
  memset(&current, 0, sizeof(current));
  current.nonce = HAL_GetUIDw0() ^ HAL_GetUIDw1() ^ DWT->CYCCNT ^ micros();
  current.resetFlags = flags;
  memcpy(current.firmware, Config::FIRMWARE_VERSION, sizeof(Config::FIRMWARE_VERSION));
  current.phase = Boot;
  // Invalidate old heartbeats only after extracting their crash context.
  retainedHeartbeat[0].magic = 0; flushRecord(retainedHeartbeat[0]);
  retainedHeartbeat[1].magic = 0; flushRecord(retainedHeartbeat[1]);
  mark(Boot);
  auto& watchdog = mbed::Watchdog::get_instance();
  watchdogMs = watchdog.get_max_timeout();
  if (watchdogMs > 30000) watchdogMs = 30000;
  watchdogReady = watchdogMs && watchdog.start(watchdogMs);
}

void CrashDiagnostics::setBootId(const char* id) {
  current.nonce = checksum(id, strlen(id));
  mark(Boot);
}
void CrashDiagnostics::mark(Phase phase) {
  current.phase = phase; current.upMs = millis(); ++current.generation;
  seal(current);
  heartbeatSlot ^= 1u;
  saveRetained(retainedHeartbeat[heartbeatSlot], current);
}
void CrashDiagnostics::mountJournal() {
  mark(FlashMount);
  auto* root = mbed::BlockDevice::get_default_instance();
  alignas(32) static uint8_t mbr[512];
  if (!root || root->init() || root->get_read_size() > sizeof(mbr)
      || sizeof(mbr) % root->get_read_size() || root->read(mbr, 0, sizeof(mbr))
      || !userPartitionSafe(mbr, root->size())) {
    log("Diagnostics: user partition unavailable/unknown; RAM + cloud replay only (no format)");
    return;
  }
  static mbed::MBRBlockDevice user(root, 4);
  static mbed::LittleFileSystem little("diag");
  static mbed::FATFileSystem fat("diagfat");
  const char* directory = nullptr;
  if (!little.mount(&user)) {
    directory = "/diag/elmajd-crash";
    journalPaths[0] = "/diag/elmajd-crash/bank-a.v1";
    journalPaths[1] = "/diag/elmajd-crash/bank-b.v1";
  } else if (!fat.mount(&user)) {
    directory = "/diagfat/elmajd-crash";
    journalPaths[0] = "/diagfat/elmajd-crash/bank-a.v1";
    journalPaths[1] = "/diagfat/elmajd-crash/bank-b.v1";
  }
  if (!directory || (mkdir(directory, 0700) && errno != EEXIST)) {
    log("Diagnostics: cannot mount/write user filesystem; retained RAM + cloud replay only");
    return;
  }
  const bool a = readBank(journalPaths[0], journal);
  const bool b = readBank(journalPaths[1], candidate);
  if (b && (!a || newer(candidate.generation, journal.generation))) {
    journal = candidate; activeBank = 1;
  } else if (!a) {
    memset(&journal, 0, sizeof(journal)); seal(journal);
  }
  flashReady = true;
  log("Diagnostics: user filesystem mounted; bounded 8-report journal ready");
  if (pendingValid && !storePending())
    log("Diagnostics: flash commit failed; report remains in retained RAM");
  if (journal.count) reportCursor = (journal.next + JOURNAL_CAPACITY - 1) % JOURNAL_CAPACITY;
  if (Serial) {
    Serial.print("Diagnostics: watchdog timeout ms="); Serial.println(watchdogReady ? watchdogMs : 0);
    Serial.print("Diagnostics: saved reports="); Serial.println(journal.count + (pendingValid ? 1 : 0));
  }
}
void CrashDiagnostics::snapshot(uint32_t epoch) {
  const uint32_t now = millis();
  if (lastSnapshot && now - lastSnapshot < 60000UL) return;
  mark(MemoryStats);
  mbed_stats_heap_t heap{};
  mbed_stats_stack_t stack{};
  mbed_stats_heap_get(&heap); mbed_stats_stack_get(&stack);
  current.heapCurrent = heap.current_size; current.heapPeak = heap.max_size;
  current.heapReserved = heap.reserved_size; current.heapFailures = heap.alloc_fail_cnt;
  current.stackMax = stack.max_size; current.stackReserved = stack.reserved_size;
  current.statsUpMs = now; current.epoch = epoch;
  lastSnapshot = now;
}
void CrashDiagnostics::operationCompleted() {
  mark(Idle);
  // Feed only after an operation returns to setup/the main loop. No feed inside
  // a potentially stuck library call, background timer or fatal-error hook.
  if (watchdogReady) mbed::Watchdog::get_instance().kick();
}
void CrashDiagnostics::connectionReset() {
  if (valid(retainedFault) && retainedFault.kind != Heartbeat) return;
  current.kind = ConnectionReset; current.upMs = millis(); seal(current);
  saveRetained(retainedFault, current);
}

bool CrashDiagnostics::appendTelemetry(char* payload, size_t capacity, uint32_t now) {
  diagnosticsPrepared = false;
  if (lastPublishValid && now - lastPublish < 60000UL) return true;
  const Record* report = pendingValid ? &pending :
      journal.count ? &journal.reports[reportCursor % journal.count] : nullptr;
  static char scratch[900];
  if (!Diagnostics::appendJson(payload, capacity, scratch, sizeof(scratch), current, report, flashReady, watchdogReady ? watchdogMs : 0)) return false;
  diagnosticsPrepared = true;
  return true;
}
void CrashDiagnostics::published(uint32_t now) {
  if (!diagnosticsPrepared) return;
  lastPublish = now; lastPublishValid = true;
  if (!pendingValid && journal.count) ++reportCursor;
  diagnosticsPrepared = false;
}
