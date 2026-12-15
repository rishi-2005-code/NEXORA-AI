// Fictional data generator only. No medical sensor, diagnosis or live monitoring.
// Serial output is signed by the authorized host, not by the microcontroller.
unsigned long counter = 0;
void setup() { Serial.begin(115200); }
void loop() {
  ++counter;
  Serial.printf("{\"synthetic\":true,\"eventId\":\"DEMO-%lu\",\"heartRate\":72}\n", counter);
  delay(5000);
}
