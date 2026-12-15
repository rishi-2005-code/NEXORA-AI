// Low-voltage bench only. ADC sample on GPIO34 with a 0–3.3V source.
// Do NOT connect mains, clinical equipment or a patient. Output is fictional engineering telemetry.
unsigned long sequence = 0;
void setup() { Serial.begin(115200); analogReadResolution(12); }
void loop() {
  int adc = analogRead(34);
  Serial.printf("{\"synthetic\":true,\"sequence\":%lu,\"adcRaw\":%d}\n", ++sequence, adc);
  delay(1000);
}
