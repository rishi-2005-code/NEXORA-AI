import { useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { BleClient } from '@capacitor-community/bluetooth-le';
import { decodeHeartRate, isFreshHeartRate } from '@/lib/mobileRuntime.mjs';

const SERVICE = '0000180d-0000-1000-8000-00805f9b34fb';
const MEASUREMENT = '00002a37-0000-1000-8000-00805f9b34fb';

export default function NativeWatchConnect({ onSaveReading, saving = false }) {
  const [device, setDevice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [heartRate, setHeartRate] = useState(null);
  const [message, setMessage] = useState('');
  const active = useRef(null);
  const lastReading = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const id = active.current;
      active.current = null;
      lastReading.current = null;
      if (id) BleClient.disconnect(id).catch(() => {});
    };
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      if (lastReading.current && !isFreshHeartRate(lastReading.current, lastReading.current.bpm, active.current, performance.now())) {
        lastReading.current = null;
        setHeartRate(null);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  async function connect() {
    if (!Capacitor.isNativePlatform()) {
      setMessage('Open the installed Android or iOS app to connect.');
      return;
    }
    if (busy || active.current) return;
    setBusy(true);
    lastReading.current = null;
    setHeartRate(null);
    setMessage('');
    let id;
    try {
      await BleClient.initialize();
      if (!(await BleClient.isEnabled())) {
        setMessage('Turn on Bluetooth in your phone settings and try again.');
        return;
      }
      const chosen = await BleClient.requestDevice({ services: [SERVICE] });
      if (!mounted.current) return;
      id = chosen.deviceId;
      active.current = id;
      await BleClient.connect(id, () => {
        if (active.current === id) {
          active.current = null;
          lastReading.current = null;
          if (mounted.current) {
            setDevice(null);
            setHeartRate(null);
            setMessage('Device disconnected.');
          }
        }
      });
      if (!mounted.current || active.current !== id) throw new Error('Device disconnected.');
      await BleClient.startNotifications(id, SERVICE, MEASUREMENT, value => {
        if (!mounted.current || active.current !== id) return;
        const bpm = decodeHeartRate(value);
        lastReading.current = bpm === null ? null : { bpm, deviceId: id, at: performance.now() };
        setHeartRate(bpm);
      });
      if (!mounted.current || active.current !== id) throw new Error('Device disconnected.');
      setDevice(chosen);
      setMessage('Connected. Waiting for heart-rate measurements.');
    } catch (error) {
      if (id) {
        if (active.current === id) active.current = null;
        await BleClient.disconnect(id).catch(() => {});
      }
      lastReading.current = null;
      if (mounted.current) {
        setDevice(null);
        setHeartRate(null);
        setMessage(error?.message || 'Bluetooth connection failed.');
      }
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  async function disconnect() {
    const id = active.current;
    if (!id || busy) return;
    setBusy(true);
    try {
      await BleClient.disconnect(id);
      active.current = null;
      lastReading.current = null;
      setDevice(null);
      setHeartRate(null);
      setMessage('Device disconnected.');
    } catch (error) {
      setMessage(error?.message || 'Could not disconnect.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl bg-neutral-900 border border-neutral-800 p-6 text-center space-y-3">
      <h3 className="font-bold">{device ? device.name || 'BLE heart-rate device' : 'Connect smartwatch'}</h3>
      <p className="text-sm text-white/60">Supports Bluetooth LE devices broadcasting the standard heart-rate service.</p>
      <button type="button" disabled={busy} onClick={device ? disconnect : connect}
        className="bg-white text-black rounded-full px-5 py-2 font-bold disabled:opacity-50">
        {busy ? 'Please follow the Bluetooth prompt…' : device ? 'Disconnect' : 'Connect Bluetooth device'}
      </button>
      {message && <p role="status" className="text-sm text-white/70">{message}</p>}
      {device && <p className="text-xl font-semibold">{heartRate === null ? 'Awaiting reading' : `${heartRate} bpm`}</p>}
      {device && onSaveReading && (
        <button type="button" disabled={busy || saving || !Number.isFinite(heartRate) || heartRate <= 0}
          onClick={() => { if (isFreshHeartRate(lastReading.current, heartRate, active.current, performance.now())) onSaveReading(heartRate); }}
          className="rounded-full bg-[#418E66] px-5 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {saving ? 'Saving…' : 'Save displayed reading'}
        </button>
      )}
      <p className="text-xs text-white/50">Live readings stay on this device unless you choose to save one to your account. Saved readings use the time of saving.</p>
    </section>
  );
}
