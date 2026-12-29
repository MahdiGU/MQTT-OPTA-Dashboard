#pragma once

#include <stdint.h>

// Pure timer: no network, output changes, allocation or reset side effects.
class ConnectionRecovery {
 public:
  explicit ConnectionRecovery(uint32_t timeoutMs) : timeoutMs_(timeoutMs) {}

  bool update(uint32_t now, bool connectionReady) {
    if (connectionReady) {
      outageActive_ = false;
      return false;
    }
    if (!outageActive_) {
      outageActive_ = true;
      outageStartedAt_ = now;
      return false;
    }
    // Unsigned elapsed time remains valid across millis() rollover.
    return static_cast<uint32_t>(now - outageStartedAt_) >= timeoutMs_;
  }

  bool outageActive() const { return outageActive_; }

 private:
  const uint32_t timeoutMs_;
  bool outageActive_ = false;
  uint32_t outageStartedAt_ = 0;
};
