#include <cassert>
#include <cstring>
#include <iostream>
#include "OptaBlue.h"
#include "Config.h"
#include "IoManager.h"
#include "TelemetryCodec.h"

Opta::Controller OptaController;
int modes[40];
uint8_t mainInputs=0;
void pinMode(uint8_t pin,uint8_t mode){modes[pin]=mode;}
void digitalWrite(uint8_t,uint8_t){}
int digitalRead(uint8_t pin){assert(pin>=A1&&pin<=A7);return(mainInputs&(1u<<pin))?HIGH:LOW;}
int analogRead(uint8_t pin){assert(pin==A0);return 1800;}
void analogReadResolution(int bits){assert(bits==12);}
uint32_t millis(){return 0;}

int main(){
  std::memset(modes,-1,sizeof(modes));
  IoManager io;io.begin();
  for(unsigned pin=A0;pin<=A7;++pin)assert(modes[pin]==INPUT);
  TelemetryFrame frame{};
  for(unsigned pin=A1;pin<=A7;++pin){
    mainInputs=1u<<pin;io.capture(frame);
    for(unsigned index=0;index<7;++index)assert(frame.inputs[index]==(index+1==pin));
  }
  auto& exp=OptaController.expansion;
  for(unsigned pin=0;pin<16;++pin){
    exp.inputs=1u<<pin;exp.reads.clear();exp.transactions=0;io.capture(frame);
    assert(frame.expansionAvailable&&frame.expansionInputsMask==(1u<<pin));
    assert(exp.transactions==1&&exp.reads.size()==16);
    for(unsigned index=0;index<16;++index)assert(exp.reads[index]==index);
    assert(frame.fanFeedbackMask==(pin<6?(1u<<pin):pin==6?192:0));
    assert(frame.coolingPadMask==(pin==7?1:pin==8?2:0));
    assert(frame.powerSourceMask==(pin==9?1:pin==10?2:0));
  }
  exp.inputs=65535;io.capture(frame);
  assert(frame.fanFeedbackMask==255&&frame.coolingPadMask==3&&frame.powerSourceMask==3);
  frame.sequence=UINT32_MAX;frame.capturedUpMs=UINT32_MAX;frame.capturedEpoch=UINT32_MAX;frame.rssi=INT32_MIN;
  char payload[Config::MQTT_PAYLOAD_CAPACITY];
  assert(TelemetryCodec::encode(frame,"0123456789abcdef0123456789abcdef",false,120,UINT32_MAX,payload,sizeof(payload)));
  assert(std::strstr(payload,"\"expansion_inputs\":65535"));
  exp.readable=false;io.capture(frame);assert(!frame.expansionAvailable);
  assert(TelemetryCodec::encode(frame,"test",false,0,0,payload,sizeof(payload)));
  assert(std::strstr(payload,"\"fan_feedback\":null")&&std::strstr(payload,"\"power_sources\":null")&&std::strstr(payload,"\"expansion_inputs\":null"));
  OptaController.missing=true;io.capture(frame);assert(!frame.expansionAvailable&&frame.expansionInputsMask==0);
  std::cout<<"PASS: only main I1 analog, seven main digital inputs, all 16 expansion digital inputs, fan/pad/power mapping, failed reads and maximum telemetry payload\n";
}
