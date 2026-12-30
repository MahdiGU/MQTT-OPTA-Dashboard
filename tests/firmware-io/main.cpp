#include <cassert>
#include <cstring>
#include <iostream>
#include <fstream>
#include "OptaBlue.h"
#include "Config.h"
#include "IoManager.h"
#include "TelemetryCodec.h"
#include "DiagnosticCodec.h"

Opta::Controller OptaController;
int modes[40];
uint8_t mainInputs=0;
void pinMode(uint8_t pin,uint8_t mode){modes[pin]=mode;}
void digitalWrite(uint8_t,uint8_t){}
int digitalRead(uint8_t pin){assert(pin>=A1&&pin<=A7);return(mainInputs&(1u<<pin))?HIGH:LOW;}
int analogRead(uint8_t){assert(false && "No analog temperature reading is permitted");return 0;}
void analogReadResolution(int){assert(false && "No ADC setup is permitted");}
uint32_t millis(){return 0;}

int main(int argc, char** argv){
  std::memset(modes,-1,sizeof(modes));
  IoManager io;io.begin();
  for(unsigned pin=A0;pin<=A7;++pin)assert(modes[pin]==INPUT);
  TelemetryFrame frame{};
  for(unsigned pin=A1;pin<=A7;++pin){
    mainInputs=1u<<pin;io.capture(frame);
    for(unsigned index=0;index<7;++index)assert(frame.inputs[index]==(index+1==pin));
    assert(frame.powerSourceMask==(pin==A1?1:pin==A2?2:0));
    assert(frame.feedChainMask==(pin>=A3&&pin<=A6?(0x1111u<<(pin-A3)):0));
  }
  mainInputs=0;
  auto& exp=OptaController.expansion;
  const uint8_t expectedFans[16]={8,1,128,4,32,64,18,0,0,0,0,0,0,0,0,0};
  for(unsigned pin=0;pin<16;++pin){
    exp.inputs=1u<<pin;exp.reads.clear();exp.transactions=0;io.capture(frame);
    assert(frame.expansionAvailable&&frame.expansionInputsMask==(1u<<pin));
    assert(exp.transactions==1&&exp.reads.size()==16);
    for(unsigned index=0;index<16;++index)assert(exp.reads[index]==index);
    assert(frame.fanFeedbackMask==expectedFans[pin]);
    assert(frame.coolingPadMask==(pin==7?2:pin==8?1:0));
    assert(frame.cisternFeedbackMask==(pin==9?7:pin==10?8:0));
    assert(frame.powerSourceMask==0);
  }
  exp.inputs=65535;io.capture(frame);
  assert(frame.fanFeedbackMask==255&&frame.coolingPadMask==3&&frame.cisternFeedbackMask==15);
  mainInputs=255;io.capture(frame);assert(frame.powerSourceMask==3&&frame.feedChainMask==65535);
  frame.sequence=UINT32_MAX;frame.capturedUpMs=UINT32_MAX;frame.capturedEpoch=UINT32_MAX;frame.rssi=INT32_MIN;
  char payload[Config::MQTT_PAYLOAD_CAPACITY];
  assert(TelemetryCodec::encode(frame,"0123456789abcdef0123456789abcdef",false,120,UINT32_MAX,payload,sizeof(payload)));
  assert(std::strstr(payload,"\"expansion_inputs\":65535"));
  assert(std::strstr(payload,"\"io_profile\":\"field-io-v4\""));
  assert(std::strstr(payload,"\"firmware\":\"4.8.0-crash-diagnostics\""));
  assert(std::strstr(payload,"\"volts\":null,\"temp_c\":null"));
  assert(std::strstr(payload,"\"feed_chains\":65535"));
  Diagnostics::Record diagnostic{};
  std::memset(&diagnostic,0xFF,offsetof(Diagnostics::Record,firmware));
  std::strcpy(diagnostic.firmware,Config::FIRMWARE_VERSION);
  diagnostic.kind=Diagnostics::MbedFatal;diagnostic.phase=Diagnostics::MqttConnect;
  Diagnostics::seal(diagnostic);
  char scratch[900];
  assert(Diagnostics::appendJson(payload,sizeof(payload),scratch,sizeof(scratch),diagnostic,&diagnostic,true,30000));
  if(argc>1){std::ofstream fixture(argv[1]);fixture<<payload;assert(fixture.good());}
  exp.readable=false;io.capture(frame);assert(!frame.expansionAvailable);
  assert(TelemetryCodec::encode(frame,"test",false,0,0,payload,sizeof(payload)));
  assert(std::strstr(payload,"\"fan_feedback\":null")&&std::strstr(payload,"\"power_sources\":3")&&std::strstr(payload,"\"expansion_inputs\":null"));
  OptaController.missing=true;io.capture(frame);assert(!frame.expansionAvailable&&frame.expansionInputsMask==0);
  std::cout<<"PASS: revised fan terminals, shared V2/V5, four cisterns, four shared feed levels, main-board power, no ADC sampling, expansion failures and maximum payload\n";
}
