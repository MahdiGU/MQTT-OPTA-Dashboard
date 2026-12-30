#include <cassert>
#include <cstring>
#include <iostream>
#include "DiagnosticRecord.h"
#include "DiagnosticCodec.h"
using namespace Diagnostics;

Record report(uint32_t generation) {
  Record r{}; r.generation = generation; r.nonce = generation;
  r.upMs = 1234; r.phase = MqttConnect; r.kind = MbedFatal;
  std::strcpy(r.firmware, "4.8.0-crash-diagnostics"); seal(r); return r;
}
void set32(uint8_t* bytes, uint32_t value) {
  for (unsigned i = 0; i < 4; ++i) bytes[i] = value >> (8*i);
}
int main() {
  Record blank{}, a = report(1), b = report(2);
  assert(!valid(blank) && !latest(blank, blank));
  assert(latest(a,b) == &b);
  assert(latest(a,blank) == &a && latest(blank,b) == &b);
  b.errorAddress ^= 0x100; assert(!valid(b) && latest(a,b) == &a);
  // A partially written inactive heartbeat cannot replace the last complete one.
  for (size_t n = 0; n < offsetof(Record, crc) + sizeof(uint32_t); ++n) {
    Record torn{}; std::memcpy(&torn, &a, n); assert(!valid(torn));
  }
  a = report(UINT32_MAX); b = report(0); assert(latest(a,b) == &b);
  b.firmware[39] = 'x'; seal(b); assert(!valid(b));
  b = report(0); b.phase = 999; seal(b); assert(!valid(b));
  Journal journal{}; seal(journal); assert(valid(journal));
  for (uint32_t i = 1; i <= 12; ++i) {
    a = report(i); assert(append(journal,a) && valid(journal));
    const uint32_t before = journal.generation;
    assert(!append(journal,a) && journal.generation == before);
  }
  assert(journal.count == 8 && journal.next == 4 && journal.generation == 12);
  // A torn inactive bank leaves a complete older bank available for recovery.
  Journal previous = journal, next = journal;
  a = report(13); assert(append(next,a));
  for (size_t n = 0; n < offsetof(Journal,crc) + sizeof(uint32_t); ++n) {
    Journal torn{}; std::memcpy(&torn,&next,n);
    assert(!valid(torn)); assert(valid(previous));
  }
  next.reports[0].heapCurrent ^= 8; seal(next); assert(!valid(next));
  a = report(14); a.kind = Heartbeat; seal(a); assert(!append(journal,a));
  uint8_t mbr[512]{}; mbr[510]=0x55;mbr[511]=0xAA;
  const uint32_t start[4]={1,2048,12288,14336}, len[4]={2047,10240,2048,14336};
  for(unsigned i=0;i<4;++i){auto* p=mbr+446+16*i;p[4]=0x0B;set32(p+8,start[i]);set32(p+12,len[i]);}
  assert(userPartitionSafe(mbr,16u*1024u*1024u));
  assert(!userPartitionSafe(mbr,13u*1024u*1024u));
  mbr[510]=0;assert(!userPartitionSafe(mbr,16u*1024u*1024u));mbr[510]=0x55;
  set32(mbr+446+16*3+8,12288);assert(!userPartitionSafe(mbr,16u*1024u*1024u));
  // Worst-case register values still fit beside maximum ordinary telemetry.
  Record maximum{};
  auto* words = reinterpret_cast<uint32_t*>(&maximum);
  for(size_t i=0;i<offsetof(Record,firmware)/4;++i) words[i]=UINT32_MAX;
  std::strcpy(maximum.firmware,"4.8.0-crash-diagnostics");
  maximum.kind=MbedFatal;maximum.phase=MqttConnect;seal(maximum);
  char payload[2304], scratch[900];
  std::memset(payload,'x',850);payload[0]='{';payload[849]='}';payload[850]=0;
  assert(appendJson(payload,sizeof(payload),scratch,sizeof(scratch),maximum,&maximum,true,30000));
  assert(std::strlen(payload)<sizeof(payload) && std::strstr(payload,"4294967295"));
  assert(std::strstr(payload,"\"kind\":\"mbed_fatal\""));
  char small[80]="{\"seq\":1}";const char* original="{\"seq\":1}";
  assert(!appendJson(small,sizeof(small),scratch,sizeof(scratch),maximum,&maximum,false,0));
  assert(!std::strcmp(small,original));
  assert(!appendJson(small,2,scratch,sizeof(scratch),maximum,&maximum,false,0));
  assert(!std::strcmp(small,original));
  assert(!appendJson(small,sizeof(small),scratch,5,maximum,&maximum,false,0));
  assert(!std::strcmp(small,original));
  char plain[2304]="{\"seq\":1}";
  assert(appendJson(plain,sizeof(plain),scratch,sizeof(scratch),maximum,nullptr,false,0));
  assert(!std::strstr(plain,"\"report\":") && std::strstr(plain,"\"flash_ready\":false"));
  std::cout << "PASS: corrupt/torn records and banks, generation rollover, bounded/deduplicated journal, safe MBR layout\n";
}
