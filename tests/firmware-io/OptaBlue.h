#pragma once
#include <cassert>
#include <vector>
#include "Arduino.h"
constexpr int GET_DIGITAL_INPUT=1,EXECUTE_OK=0,EXPANSION_OPTA_DIGITAL_MEC=1;
namespace Opta {
struct Expansion {};
struct DigitalExpansion:Expansion {
  uint16_t inputs=0;
  bool readable=true;
  unsigned transactions=0;
  std::vector<uint8_t> reads;
  int execute(int command){assert(command==GET_DIGITAL_INPUT);++transactions;return readable?EXECUTE_OK:1;}
  int digitalRead(int pin,bool update){assert(pin>=0&&pin<16&&!update);reads.push_back(pin);return(inputs&(1u<<pin))?HIGH:LOW;}
};
struct Controller {
  DigitalExpansion expansion;
  bool missing=false;
  void begin(){}
  void update(){}
  unsigned getExpansionNum(){return missing?0:1;}
  int getExpansionType(uint8_t){return EXPANSION_OPTA_DIGITAL_MEC;}
  Expansion* getExpansionPtr(uint8_t){return &expansion;}
};
}
extern Opta::Controller OptaController;
