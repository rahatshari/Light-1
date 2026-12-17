export interface ScannedBleDevice {
  deviceId: string;
  name: string | null;
  rssi: number | null;
  source: 'scan' | 'bonded' | 'connected';
  uuids: string[];
  lastSeenAt: number;
}

const LAMP_NAME_PATTERNS = [
  'elk',
  'bledom',
  'ble',
  'g63',
  'g-63',
  'g-lamp',
  'glamp',
  'nh-69',
  'nh69',
  'bt-3401',
  'bt3401',
  'bt-2301',
  'bt2301',
  'b2301',
  'led',
  'ledble',
  'melk',
  'bj_led',
  'bj-led',
  'lamp',
  'light',
  'lotus',
  'happy',
  'triones',
  'ilink',
  'magic',
  'zengge',
  'qhm',
  'rgb',
  'smart',
  'aura',
  'mood',
  'strip',
  'bulb',
  'speaker',
  'clock',
];

export function isLikelyLampDevice(name: string | null | undefined): boolean {
  if (!name) return false;
  const lower = name.toLowerCase();
  return LAMP_NAME_PATTERNS.some((kw) => lower.includes(kw));
}

export function getSignalStrengthBars(rssi: number | null | undefined): 0 | 1 | 2 | 3 | 4 {
  if (typeof rssi !== 'number' || Number.isNaN(rssi)) return 0;
  if (rssi >= -60) return 4;
  if (rssi >= -72) return 3;
  if (rssi >= -85) return 2;
  return 1;
}

/**
 * Merges a newly discovered or paired BLE device into the existing list,
 * preserving known names/UUIDs and keeping likely lamp devices + strong signals on top.
 */
export function mergeAndSortScannedDevices(
  existing: ScannedBleDevice[],
  incoming: ScannedBleDevice
): ScannedBleDevice[] {
  const key = incoming.deviceId.toUpperCase();
  const map = new Map<string, ScannedBleDevice>();

  for (const item of existing) {
    map.set(item.deviceId.toUpperCase(), item);
  }

  const prev = map.get(key);
  if (prev) {
    const mergedUuids = Array.from(new Set([...prev.uuids, ...incoming.uuids]));
    // Prefer 'connected' > 'scan' > 'bonded' if already live-discovered
    const mergedSource: ScannedBleDevice['source'] =
      prev.source === 'connected' || incoming.source === 'connected'
        ? 'connected'
        : prev.source === 'scan' || incoming.source === 'scan'
          ? 'scan'
          : 'bonded';
    map.set(key, {
      deviceId: incoming.deviceId,
      name: incoming.name?.trim() || prev.name || null,
      rssi: incoming.rssi ?? prev.rssi,
      source: mergedSource,
      uuids: mergedUuids,
      lastSeenAt: Math.max(prev.lastSeenAt, incoming.lastSeenAt),
    });
  } else {
    map.set(key, {
      ...incoming,
      name: incoming.name?.trim() || null,
    });
  }

  return Array.from(map.values()).sort((a, b) => {
    const aLamp = isLikelyLampDevice(a.name) ? 1 : 0;
    const bLamp = isLikelyLampDevice(b.name) ? 1 : 0;
    if (aLamp !== bLamp) return bLamp - aLamp;

    const aNamed = a.name ? 1 : 0;
    const bNamed = b.name ? 1 : 0;
    if (aNamed !== bNamed) return bNamed - aNamed;

    const aRssi = a.rssi ?? -120;
    const bRssi = b.rssi ?? -120;
    if (aRssi !== bRssi) return bRssi - aRssi;

    return (a.name ?? a.deviceId).localeCompare(b.name ?? b.deviceId);
  });
}
