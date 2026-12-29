#include <cassert>
#include <cstdint>
#include <iostream>
#include "Config.h"
#include "ConnectionRecovery.h"

int main() {
  const uint32_t deadline=600000;
  assert(Config::CONNECTION_RESET_MS==deadline);
  assert(Config::WIFI_RETRY_MS==20000 && Config::MQTT_RETRY_MS==5000);

  // Cold boot without connectivity, including millis()==0.
  ConnectionRecovery startup(deadline);
  assert(!startup.update(0,false) && startup.outageActive());
  assert(!startup.update(deadline-1,false));
  assert(startup.update(deadline,false));

  // Frequent failed retries and both loop checks must not postpone the deadline.
  ConnectionRecovery retries(deadline);
  const uint32_t start=1234;
  for(uint32_t elapsed=0;elapsed<deadline;elapsed+=5000) {
    assert(!retries.update(start+elapsed,false));
    assert(!retries.update(start+elapsed,false));
  }
  assert(retries.update(start+deadline,false));

  // Healthy Wi-Fi+MQTT cancels even at the deadline and gives a later outage its own timer.
  ConnectionRecovery recovered(deadline);
  assert(!recovered.update(100,false));
  assert(!recovered.update(100+deadline,true) && !recovered.outageActive());
  assert(!recovered.update(100+deadline+5000,true));
  const uint32_t second=100+deadline+10000;
  assert(!recovered.update(second,false));
  assert(!recovered.update(second+deadline-1,false));
  assert(recovered.update(second+deadline,false));

  // Unsigned elapsed time must work when the 32-bit millisecond counter wraps.
  ConnectionRecovery wrap(deadline);
  const uint32_t nearWrap=UINT32_MAX-10000;
  assert(!wrap.update(nearWrap,false));
  assert(!wrap.update(static_cast<uint32_t>(nearWrap+deadline-1),false));
  assert(wrap.update(static_cast<uint32_t>(nearWrap+deadline),false));

  // Healthy operation must never accumulate outage time or request a reset.
  ConnectionRecovery healthy(deadline);
  assert(!healthy.update(0,true));
  assert(!healthy.update(UINT32_MAX,true) && !healthy.outageActive());
  std::cout<<"PASS: ten-minute cold-start/outage reset, unchanged retries, no retry timer extension, recovery cancellation, fresh outage and millis rollover\n";
}
