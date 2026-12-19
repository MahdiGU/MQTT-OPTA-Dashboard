#pragma once
#include <cstdint>
#include <cstddef>
constexpr uint8_t A0=0,A1=1,A2=2,A3=3,A4=4,A5=5,A6=6,A7=7;
constexpr uint8_t D0=20,D1=21,D2=22,D3=23;
constexpr uint8_t LED_D0=30,LED_D1=31,LED_D2=32,LED_D3=33;
constexpr uint8_t INPUT=0,OUTPUT=1,HIGH=1,LOW=0;
void pinMode(uint8_t,uint8_t);
void digitalWrite(uint8_t,uint8_t);
int digitalRead(uint8_t);
int analogRead(uint8_t);
void analogReadResolution(int);
uint32_t millis();
