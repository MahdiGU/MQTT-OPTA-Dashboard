#include "IoManager.h"

#include <math.h>
#include <OptaBlue.h>
#include "Config.h"

namespace {
constexpr uint8_t RELAY_PINS[4] = {D0, D1, D2, D3};
constexpr uint8_t LED_PINS[4] = {LED_D0, LED_D1, LED_D2, LED_D3};
constexpr uint8_t DIGITAL_INPUT_PINS[7] = {A1, A2, A3, A4, A5, A6, A7};
}

void IoManager::begin() {
  for (uint8_t i = 0; i < 4; ++i) {
    pinMode(RELAY_PINS[i], OUTPUT);
    pinMode(LED_PINS[i], OUTPUT);
    setOutput(i, false);
  }
  for (uint8_t pin : DIGITAL_INPUT_PINS) {
    pinMode(pin, INPUT);
  }
  pinMode(A0, INPUT); // Spare I1; no analog temperature is sampled.
  OptaController.begin();
}

void IoManager::updateExpansion() {
  OptaController.update();
}

void IoManager::capture(TelemetryFrame& frame) const {
  for (uint8_t i = 0; i < 4; ++i) {
    frame.outputs[i] = outputs_[i];
    frame.leds[i] = leds_[i];
  }
  for (uint8_t i = 0; i < 7; ++i) {
    frame.inputs[i] = digitalRead(DIGITAL_INPUT_PINS[i]) == HIGH;
  }
  frame.temperature = {NAN, NAN, true}; // Fan-based estimate is computed in Supabase.
  frame.powerSourceMask = (frame.inputs[0] ? 1 : 0) | (frame.inputs[1] ? 2 : 0);
  frame.feedChainsAvailable = true;
  frame.feedChainMask = 0;
  for (uint8_t row = 0; row < 4; ++row) {
    for (uint8_t level = 0; level < 4; ++level) {
      if (frame.inputs[level + 2]) frame.feedChainMask |= 1u << (row * 4 + level);
    }
  }
  captureExpansionFeedback(frame);
}

void IoManager::captureExpansionFeedback(TelemetryFrame& frame) const {
  frame.expansionAvailable = false;
  frame.fanFeedbackMask = 0;
  frame.coolingPadMask = 0;
  frame.cisternFeedbackMask = 0;
  frame.expansionInputsMask = 0;
  const uint8_t slot = Config::FEEDBACK_EXPANSION_SLOT;
  if (slot >= OptaController.getExpansionNum() ||
      OptaController.getExpansionType(slot) != EXPANSION_OPTA_DIGITAL_MEC) {
    return;
  }

  auto* expansion = static_cast<Opta::DigitalExpansion*>(OptaController.getExpansionPtr(slot));
  // Read all inputs once and use the cached bits only after a successful bus transaction.
  if (!expansion || expansion->execute(GET_DIGITAL_INPUT) != EXECUTE_OK) {
    return;
  }

  // Every expansion terminal I1..I16 is read digitally, including spare inputs.
  // The D1608E library exposes input reads rather than a pinMode API.
  for (uint8_t pin = 0; pin < Config::EXPANSION_DIGITAL_INPUT_COUNT; ++pin) {
    if (expansion->digitalRead(pin, false) == HIGH) {
      frame.expansionInputsMask |= 1u << pin;
    }
  }
  for (uint8_t fan = 0; fan < 8; ++fan) {
    if (frame.expansionInputsMask & (1u << Config::FAN_INPUTS[fan])) {
      frame.fanFeedbackMask |= 1u << fan;
    }
  }
  for (uint8_t pad = 0; pad < 2; ++pad) {
    if (frame.expansionInputsMask & (1u << Config::PAD_INPUTS[pad])) {
      frame.coolingPadMask |= 1u << pad;
    }
  }
  for (uint8_t cistern = 0; cistern < 3; ++cistern) {
    if (frame.expansionInputsMask & (1u << Config::CISTERN_INPUTS[cistern])) {
      frame.cisternFeedbackMask |= 1u << cistern;
    }
  }
  frame.expansionAvailable = true;
}

void IoManager::setOutput(uint8_t index, bool on) {
  if (index >= 4) return;
  outputs_[index] = on;
  digitalWrite(RELAY_PINS[index], on ? HIGH : LOW);
  setLed(index, on);
}

void IoManager::setLed(uint8_t index, bool on) {
  if (index >= 4) return;
  leds_[index] = on;
  digitalWrite(LED_PINS[index], on ? HIGH : LOW);
}

bool IoManager::outputState(uint8_t index) const {
  return index < 4 ? outputs_[index] : false;
}

bool IoManager::ledState(uint8_t index) const {
  return index < 4 ? leds_[index] : false;
}

void IoManager::showConnectionStage(uint8_t stage) const {
  const bool blink = ((millis() / 500) % 2) == 1;
  for (uint8_t pin : LED_PINS) digitalWrite(pin, LOW);
  if (stage == 0) {
    digitalWrite(LED_PINS[0], blink ? HIGH : LOW);
  } else {
    digitalWrite(LED_PINS[0], HIGH);
    digitalWrite(LED_PINS[1], blink ? HIGH : LOW);
  }
}

void IoManager::restoreLeds() const {
  for (uint8_t i = 0; i < 4; ++i) {
    digitalWrite(LED_PINS[i], leds_[i] ? HIGH : LOW);
  }
}
