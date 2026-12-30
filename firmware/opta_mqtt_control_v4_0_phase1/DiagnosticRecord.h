#pragma once

// Portable, allocation-free record format. CRC detects torn/corrupt storage;
// it is not an authentication mechanism. No pointers are dereferenced on replay.
#include <stddef.h>
#include <stdint.h>
#include <string.h>

namespace Diagnostics {
constexpr uint32_t MAGIC = 0x454D4431;
constexpr uint32_t VERSION = 1;
enum Kind : uint32_t { Heartbeat = 0, MbedFatal = 1, WatchdogReset = 2, ConnectionReset = 3 };
enum Phase : uint32_t {
  Boot = 0, IoBegin, FlashMount, FlashWrite, Wifi, Mqtt, MqttStop,
  MqttConnect, MqttPoll, Ntp, Sample, Publish, Expansion, MemoryStats, Idle
};

struct alignas(32) Record {
  uint32_t magic, version, size, generation, kind, nonce, upMs, phase, epoch;
  uint32_t resetFlags, errorStatus, errorAddress, errorValue;
  uint32_t threadId, threadEntry, stackSize, stackMem, currentSp;
  uint32_t cfsr, hfsr, bfar, mmfar;
  uint32_t heapCurrent, heapPeak, heapReserved, heapFailures;
  uint32_t stackMax, stackReserved, statsUpMs;
  char firmware[40];
  uint32_t crc;
};
static_assert(sizeof(Record) % 32 == 0, "Cache-line aligned retained record");

inline uint32_t checksum(const void* bytes, size_t size) {
  const auto* data = static_cast<const uint8_t*>(bytes);
  uint32_t crc = 0xFFFFFFFFu;
  for (size_t i = 0; i < size; ++i) {
    crc ^= data[i];
    for (unsigned bit = 0; bit < 8; ++bit)
      crc = (crc >> 1) ^ (0xEDB88320u & (0u - (crc & 1u)));
  }
  return ~crc;
}
inline void seal(Record& record) {
  record.magic = MAGIC; record.version = VERSION; record.size = sizeof(Record);
  record.crc = checksum(&record, offsetof(Record, crc));
}
inline bool valid(const Record& record) {
  return record.magic == MAGIC && record.version == VERSION && record.size == sizeof(Record)
      && record.kind <= ConnectionReset && record.phase <= Idle
      && record.firmware[sizeof(record.firmware) - 1] == '\0'
      && record.crc == checksum(&record, offsetof(Record, crc));
}
inline bool newer(uint32_t left, uint32_t right) {
  return static_cast<int32_t>(left - right) > 0;
}
inline const Record* latest(const Record& a, const Record& b) {
  const bool av = valid(a), bv = valid(b);
  if (!av) return bv ? &b : nullptr;
  return !bv || newer(a.generation, b.generation) ? &a : &b;
}
inline bool sameReport(const Record& a, const Record& b) {
  return a.nonce == b.nonce && a.upMs == b.upMs && a.crc == b.crc;
}
constexpr size_t JOURNAL_CAPACITY = 8;
struct Journal {
  uint32_t magic, version, generation, count, next;
  Record reports[JOURNAL_CAPACITY];
  uint32_t crc;
};
inline void seal(Journal& journal) {
  journal.magic = MAGIC; journal.version = VERSION;
  journal.crc = checksum(&journal, offsetof(Journal, crc));
}
inline bool valid(const Journal& journal) {
  if (journal.magic != MAGIC || journal.version != VERSION || journal.count > JOURNAL_CAPACITY
      || journal.next >= JOURNAL_CAPACITY
      || journal.crc != checksum(&journal, offsetof(Journal, crc))) return false;
  for (size_t i = 0; i < journal.count; ++i)
    if (!valid(journal.reports[i]) || journal.reports[i].kind == Heartbeat) return false;
  return true;
}
inline bool append(Journal& journal, const Record& record) {
  if (!valid(record) || record.kind == Heartbeat) return false;
  for (size_t i = 0; i < journal.count; ++i)
    if (sameReport(journal.reports[i], record)) return false;
  journal.reports[journal.next] = record;
  journal.next = (journal.next + 1) % JOURNAL_CAPACITY;
  if (journal.count < JOURNAL_CAPACITY) ++journal.count;
  ++journal.generation;
  seal(journal);
  return true;
}
// Validate the existing standard Opta MBR before mounting partition 4.
// Unknown/overlapping layouts fail closed; no partition creation or formatting.
inline uint32_t little32(const uint8_t* p) {
  return uint32_t(p[0]) | (uint32_t(p[1]) << 8) | (uint32_t(p[2]) << 16) | (uint32_t(p[3]) << 24);
}
inline bool userPartitionSafe(const uint8_t* mbr, uint64_t deviceSize) {
  if (mbr[510] != 0x55 || mbr[511] != 0xAA) return false;
  uint64_t previousEnd = 512;
  for (unsigned i = 0; i < 4; ++i) {
    const uint8_t* p = mbr + 446 + 16 * i;
    const uint64_t start = uint64_t(little32(p + 8)) * 512;
    const uint64_t length = uint64_t(little32(p + 12)) * 512;
    if (!p[4] || !length || start < previousEnd || start + length > deviceSize) return false;
    previousEnd = start + length;
    // Core 4.6.0's user partition: 7 MiB..14 MiB. Do not guess on another layout.
    if (i == 3 && (start != 7u * 1024u * 1024u || length != 7u * 1024u * 1024u)) return false;
  }
  return true;
}
} // namespace Diagnostics
