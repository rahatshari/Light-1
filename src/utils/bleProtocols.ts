import { clamp, RgbColor } from './colorMath';

export type BleProtocolId =
  | 'elk_bledom'
  | 'happy_lighting'
  | 'magic_led'
  | 'jieli_ilink'
  | 'custom';

export interface BleProtocolProfile {
  id: BleProtocolId;
  name: string;
  chipsets: string;
  serviceUuid: string;
  writeCharUuid: string;
  descriptionBn: string;
  descriptionEn: string;
}

export const BLE_PROTOCOLS: Record<BleProtocolId, BleProtocolProfile> = {
  elk_bledom: {
    id: 'elk_bledom',
    name: 'ELK-BLEDOM / LotusLantern',
    chipsets: 'G63, NH-69, BT-3401, LotusLamp',
    serviceUuid: '0000fff0-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '0000fff3-0000-1000-8000-00805f9b34fb',
    descriptionBn: 'বেশিরভাগ G-আকৃতির স্মার্ট ল্যাম্প ও স্পিকারে ব্যবহৃত স্ট্যান্ডার্ড প্রোটোকল (FFF0/FFF3)।',
    descriptionEn: 'Standard protocol used by most G-shape smart atmosphere lamps (FFF0/FFF3).',
  },
  happy_lighting: {
    id: 'happy_lighting',
    name: 'HappyLighting / Triones',
    chipsets: 'Triones, LEDBLE, QHM-D',
    serviceUuid: '0000ffd5-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '0000ffd9-0000-1000-8000-00805f9b34fb',
    descriptionBn: 'HappyLighting ও Triones চিপসেট ভিত্তিক RGB ল্যাম্পের জন্য (FFD5/FFD9)।',
    descriptionEn: 'Protocol for HappyLighting and Triones RGB LED lamp chipsets (FFD5/FFD9).',
  },
  jieli_ilink: {
    id: 'jieli_ilink',
    name: 'JieLi / iLink Smart Lamp',
    chipsets: 'G63-BLE, NH-69, iLink, SmartLight',
    serviceUuid: '0000ae30-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '0000ae01-0000-1000-8000-00805f9b34fb',
    descriptionBn: 'JieLi ও iLink স্পিকার-ল্যাম্প চিপসেটের জন্য (AE30/AE01 বা A032)।',
    descriptionEn: 'For JieLi and iLink Bluetooth speaker-lamp chipsets (AE30/AE01 or A032).',
  },
  magic_led: {
    id: 'magic_led',
    name: 'MagicLED / Zengge',
    chipsets: 'LEDnetWF, Zengge, MagicHome',
    serviceUuid: '0000ffe5-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '0000ffe9-0000-1000-8000-00805f9b34fb',
    descriptionBn: 'Zengge ও MagicHome BLE কন্ট্রোলার সাপোর্ট করে (FFE5/FFE9)।',
    descriptionEn: 'Supports Zengge and MagicHome BLE LED controllers (FFE5/FFE9).',
  },
  custom: {
    id: 'custom',
    name: 'Generic / Custom GATT',
    chipsets: 'Custom UUID / Any BLE Lamp',
    serviceUuid: '0000ae01-0000-1000-8000-00805f9b34fb',
    writeCharUuid: '0000ae02-0000-1000-8000-00805f9b34fb',
    descriptionBn: 'যেকোনো কাস্টম UUID বা অজানা BLE লাইটের জন্য ম্যানুয়াল কমান্ড মোড।',
    descriptionEn: 'Manual service/characteristic mode for custom or unlisted BLE lamps.',
  },
};

export const OPTIONAL_BLE_SERVICES: string[] = [
  // ELK-BLEDOM / LotusLantern / Generic FFxx LED services
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '0000ff01-0000-1000-8000-00805f9b34fb',
  '0000ff10-0000-1000-8000-00805f9b34fb',
  '0000ff12-0000-1000-8000-00805f9b34fb',
  '0000ff20-0000-1000-8000-00805f9b34fb',
  '0000ffb0-0000-1000-8000-00805f9b34fb',
  '0000ffc0-0000-1000-8000-00805f9b34fb',
  '0000ffa0-0000-1000-8000-00805f9b34fb',
  '0000ff90-0000-1000-8000-00805f9b34fb',
  '000000ff-0000-1000-8000-00805f9b34fb',
  // HappyLighting / Triones / LEDBLE
  '0000ffd0-0000-1000-8000-00805f9b34fb',
  '0000ffd5-0000-1000-8000-00805f9b34fb',
  // MagicLED / Zengge / HM-10 / CXW SmartLight PRO UART
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ffe5-0000-1000-8000-00805f9b34fb',
  '0000fee0-0000-1000-8000-00805f9b34fb',
  '0000fee1-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
  // JieLi / Bluetrum / Beken / Smart G-Lamp / iLink
  '0000ae00-0000-1000-8000-00805f9b34fb',
  '0000ae01-0000-1000-8000-00805f9b34fb',
  '0000ae10-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000ae3a-0000-1000-8000-00805f9b34fb',
  '0000ae3b-0000-1000-8000-00805f9b34fb',
  '0000af00-0000-1000-8000-00805f9b34fb',
  '0000af30-0000-1000-8000-00805f9b34fb',
  '0000a032-0000-1000-8000-00805f9b34fb',
  '0000a040-0000-1000-8000-00805f9b34fb',
  // Tuya / Telink / Generic smart bulb & speaker BLE services
  '00001910-0000-1000-8000-00805f9b34fb',
  '0000fd00-0000-1000-8000-00805f9b34fb',
  '0000fd50-0000-1000-8000-00805f9b34fb',
  '0000fe00-0000-1000-8000-00805f9b34fb',
  '0000fe59-0000-1000-8000-00805f9b34fb',
  '0000fe95-0000-1000-8000-00805f9b34fb',
  '0000fa00-0000-1000-8000-00805f9b34fb',
  '0000f000-0000-1000-8000-00805f9b34fb',
  '0000e0ff-0000-1000-8000-00805f9b34fb',
  '0000cc00-0000-1000-8000-00805f9b34fb',
  '00001000-0000-1000-8000-00805f9b34fb',
  // Nordic UART, ISSC Transparent UART & Telink Mesh
  '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '00010203-0405-0607-0809-0a0b0c0d1910',
  // Standard GATT Device Info & Battery
  '0000180a-0000-1000-8000-00805f9b34fb',
  '0000180f-0000-1000-8000-00805f9b34fb',
];

export type SceneId =
  | 'solid'
  | 'sunrise'
  | 'rainbow'
  | 'ocean'
  | 'candle'
  | 'breathe'
  | 'aurora'
  | 'party'
  | 'reading';

export interface LightingScene {
  id: Exclude<SceneId, 'solid'>;
  nameBn: string;
  nameEn: string;
  subtitleBn: string;
  subtitleEn: string;
  colors: string[];
  elkModeByte: number;
  happyModeByte: number;
  defaultSpeed: number;
}

export const LIGHTING_SCENES: LightingScene[] = [
  {
    id: 'sunrise',
    nameBn: 'সূর্যোদয়',
    nameEn: 'Sunrise Wake',
    subtitleBn: 'নরম সোনালি ও কমলা আভা',
    subtitleEn: 'Warm amber to soft golden glow',
    colors: ['#FF4D1A', '#FF8E3C', '#FFD580'],
    elkModeByte: 0x87,
    happyModeByte: 0x25,
    defaultSpeed: 35,
  },
  {
    id: 'rainbow',
    nameBn: 'রংধনু প্রবাহ',
    nameEn: 'Rainbow Flow',
    subtitleBn: 'মসৃণ ৭ রঙের পরিবর্তন',
    subtitleEn: 'Smooth full-spectrum fade',
    colors: ['#FF4D4D', '#FFB84D', '#4ADE80', '#38BDF8', '#A78BFA'],
    elkModeByte: 0x8b,
    happyModeByte: 0x25,
    defaultSpeed: 55,
  },
  {
    id: 'ocean',
    nameBn: 'গভীর সমুদ্র',
    nameEn: 'Ocean Pulse',
    subtitleBn: 'নীল ও টিল রঙের শান্ত ঢেউ',
    subtitleEn: 'Calm blue and teal waves',
    colors: ['#0284C7', '#06B6D4', '#38BDF8'],
    elkModeByte: 0x8a,
    happyModeByte: 0x28,
    defaultSpeed: 40,
  },
  {
    id: 'candle',
    nameBn: 'মোমবাতি',
    nameEn: 'Candle Flicker',
    subtitleBn: 'উষ্ণ প্রাকৃতিক শিখার কম্পন',
    subtitleEn: 'Gentle warm flame shimmer',
    colors: ['#F59E0B', '#EA580C', '#FDE68A'],
    elkModeByte: 0x88,
    happyModeByte: 0x26,
    defaultSpeed: 62,
  },
  {
    id: 'breathe',
    nameBn: 'শান্ত শ্বাস',
    nameEn: 'Calm Breathe',
    subtitleBn: 'ঘুমের আগে ধীরে উজ্জ্বলতা কমা-বাড়া',
    subtitleEn: 'Slow meditative dimming cycle',
    colors: ['#FB923C', '#FDBA74', '#FEF3C7'],
    elkModeByte: 0x8d,
    happyModeByte: 0x27,
    defaultSpeed: 28,
  },
  {
    id: 'aurora',
    nameBn: 'অরোরা রাত',
    nameEn: 'Aurora Night',
    subtitleBn: 'সবুজ ও ফিরোজা মেরুজ্যোতি',
    subtitleEn: 'Emerald and cyan polar drift',
    colors: ['#10B981', '#06B6D4', '#6366F1'],
    elkModeByte: 0x8c,
    happyModeByte: 0x2c,
    defaultSpeed: 45,
  },
  {
    id: 'party',
    nameBn: 'পার্টি ফ্ল্যাশ',
    nameEn: 'Party Strobe',
    subtitleBn: 'উৎসবের দ্রুত রঙ পরিবর্তন',
    subtitleEn: 'Energetic multi-color jump',
    colors: ['#F43F5E', '#FACC15', '#22D3EE', '#E879F9'],
    elkModeByte: 0x95,
    happyModeByte: 0x38,
    defaultSpeed: 82,
  },
  {
    id: 'reading',
    nameBn: 'পড়ার আলো',
    nameEn: 'Focus Reading',
    subtitleBn: 'চোখের আরামদায়ক স্থির উষ্ণ সাদা',
    subtitleEn: 'Steady eye-comfort warm white',
    colors: ['#FFF1D6', '#FDE8C4', '#FFF9EB'],
    elkModeByte: 0x86,
    happyModeByte: 0x2a,
    defaultSpeed: 20,
  },
];

export function encodePowerPacket(protocol: BleProtocolId, isOn: boolean): Uint8Array {
  if (protocol === 'happy_lighting' || protocol === 'magic_led') {
    return new Uint8Array([0xcc, isOn ? 0x23 : 0x24, 0x33]);
  }
  if (protocol === 'jieli_ilink') {
    // JieLi / iLink Smart Lamp power frame: 55 AA 01 08 01 <01|00> <checksum>
    const stateByte = isOn ? 0x01 : 0x00;
    const checksum = (0x01 + 0x08 + 0x01 + stateByte) & 0xff;
    return new Uint8Array([0x55, 0xaa, 0x01, 0x08, 0x01, stateByte, checksum]);
  }
  // ELK-BLEDOM / LotusLantern / Custom default
  return new Uint8Array([
    0x7e,
    0x00,
    0x04,
    isOn ? 0xf0 : 0x00,
    0x00,
    isOn ? 0x01 : 0x00,
    0xff,
    0x00,
    0xef,
  ]);
}

export function encodeColorPacket(protocol: BleProtocolId, color: RgbColor): Uint8Array {
  const r = Math.round(clamp(color.r, 0, 255));
  const g = Math.round(clamp(color.g, 0, 255));
  const b = Math.round(clamp(color.b, 0, 255));

  if (protocol === 'happy_lighting' || protocol === 'magic_led') {
    return new Uint8Array([0x56, r, g, b, 0x00, 0xf0, 0xaa]);
  }
  if (protocol === 'jieli_ilink') {
    // JieLi / iLink RGB frame: 55 AA 03 08 03 R G B <checksum>
    const checksum = (0x03 + 0x08 + 0x03 + r + g + b) & 0xff;
    return new Uint8Array([0x55, 0xaa, 0x03, 0x08, 0x03, r, g, b, checksum]);
  }
  return new Uint8Array([0x7e, 0x00, 0x05, 0x03, r, g, b, 0x00, 0xef]);
}

export function encodeBrightnessPacket(
  protocol: BleProtocolId,
  brightnessPercent: number,
  currentColor: RgbColor
): Uint8Array {
  const level = Math.round(clamp(brightnessPercent, 1, 100));
  if (protocol === 'happy_lighting' || protocol === 'magic_led') {
    const scale = level / 100;
    return encodeColorPacket(protocol, {
      r: Math.round(currentColor.r * scale),
      g: Math.round(currentColor.g * scale),
      b: Math.round(currentColor.b * scale),
    });
  }
  if (protocol === 'jieli_ilink') {
    const scaled = Math.round((level / 100) * 255);
    const checksum = (0x01 + 0x08 + 0x02 + scaled) & 0xff;
    return new Uint8Array([0x55, 0xaa, 0x01, 0x08, 0x02, scaled, checksum]);
  }
  return new Uint8Array([0x7e, 0x00, 0x01, level, 0x00, 0x00, 0x00, 0x00, 0xef]);
}

export function encodeScenePacket(
  protocol: BleProtocolId,
  scene: LightingScene,
  speedPercent: number
): Uint8Array {
  const speed = Math.round(clamp(speedPercent, 1, 100));
  if (protocol === 'happy_lighting' || protocol === 'magic_led') {
    // HappyLighting uses inverted speed delay (1=fastest, 31=slowest)
    const delay = Math.round(clamp(32 - (speed / 100) * 31, 1, 31));
    return new Uint8Array([0xbb, scene.happyModeByte, delay, 0x44]);
  }
  if (protocol === 'jieli_ilink') {
    const modeIdx = (scene.elkModeByte - 0x85) & 0xff;
    const checksum = (0x02 + 0x08 + 0x06 + modeIdx + speed) & 0xff;
    return new Uint8Array([0x55, 0xaa, 0x02, 0x08, 0x06, modeIdx, speed, checksum]);
  }
  return new Uint8Array([0x7e, 0x00, 0x03, scene.elkModeByte, 0x03, 0x00, 0x00, 0x00, 0xef]);
}

export function encodeSpeedPacket(protocol: BleProtocolId, speedPercent: number): Uint8Array {
  const speed = Math.round(clamp(speedPercent, 1, 100));
  if (protocol === 'happy_lighting' || protocol === 'magic_led') {
    const delay = Math.round(clamp(32 - (speed / 100) * 31, 1, 31));
    return new Uint8Array([0xbb, 0x25, delay, 0x44]);
  }
  if (protocol === 'jieli_ilink') {
    const checksum = (0x01 + 0x08 + 0x07 + speed) & 0xff;
    return new Uint8Array([0x55, 0xaa, 0x01, 0x08, 0x07, speed, checksum]);
  }
  return new Uint8Array([0x7e, 0x00, 0x02, speed, 0x00, 0x00, 0x00, 0x00, 0xef]);
}

export function encodeTimeSyncPacket(protocol: BleProtocolId, date: Date): Uint8Array {
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = date.getSeconds();
  // Monday=1 ... Sunday=7
  const weekday = date.getDay() === 0 ? 7 : date.getDay();

  if (protocol === 'happy_lighting' || protocol === 'magic_led') {
    return new Uint8Array([0x10, 0x14, hours, minutes, seconds, weekday, 0x0f]);
  }
  if (protocol === 'jieli_ilink') {
    const checksum = (0x04 + 0x08 + 0x09 + hours + minutes + seconds + weekday) & 0xff;
    return new Uint8Array([0x55, 0xaa, 0x04, 0x08, 0x09, hours, minutes, seconds, weekday, checksum]);
  }
  return new Uint8Array([0x7e, 0x00, 0x83, hours, minutes, seconds, weekday, 0x00, 0xef]);
}

export function formatBytesHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join(' ');
}

export function parseHexCommand(input: string): Uint8Array | null {
  const withoutPrefixes = input.trim().replace(/0x/gi, '');
  if (!withoutPrefixes) return null;
  if (/[^0-9a-fA-F\s,:-]/.test(withoutPrefixes)) return null;

  const tokens = withoutPrefixes
    .split(/[\s,:-]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) return null;

  // Support compact even-length hex string like "7E0004F00001FF00EF"
  if (tokens.length === 1 && tokens[0].length > 2) {
    if (tokens[0].length % 2 !== 0) return null;
    const out = new Uint8Array(tokens[0].length / 2);
    for (let i = 0; i < out.length; i++) {
      const byte = parseInt(tokens[0].slice(i * 2, i * 2 + 2), 16);
      if (Number.isNaN(byte)) return null;
      out[i] = byte;
    }
    return out;
  }

  const bytes: number[] = [];
  for (const token of tokens) {
    if (token.length > 2 || !/^[0-9a-fA-F]{1,2}$/.test(token)) {
      return null;
    }
    bytes.push(parseInt(token, 16));
  }
  return new Uint8Array(bytes);
}

export function detectProtocolFromServices(serviceUuids: string[]): BleProtocolId {
  const lower = serviceUuids.map((u) => u.toLowerCase());
  if (lower.some((u) => u.includes('fff0'))) return 'elk_bledom';
  if (lower.some((u) => u.includes('ffd5') || u.includes('ffd0'))) return 'happy_lighting';
  if (lower.some((u) => u.includes('ae30') || u.includes('a032') || u.includes('a040'))) {
    return 'jieli_ilink';
  }
  if (lower.some((u) => u.includes('ffe5') || u.includes('ffe0'))) return 'magic_led';
  return 'custom';
}

export interface CharacteristicCandidate {
  serviceUuid: string;
  characteristicUuid: string;
  canWrite: boolean;
  canWriteWithoutResponse: boolean;
  canNotify: boolean;
}

const STANDARD_NON_LED_SERVICE_PREFIXES = [
  '00001800', // Generic Access (e.g. writable Device Name 0x2A00)
  '00001801', // Generic Attribute (Service Changed 0x2A05)
  '0000180a', // Device Information
  '0000180f', // Battery Service
  '00001812', // Human Interface Device
];

export function isStandardNonLedService(serviceUuid: string): boolean {
  const lower = serviceUuid.toLowerCase();
  return STANDARD_NON_LED_SERVICE_PREFIXES.some(
    (prefix) => lower === prefix || lower.startsWith(`${prefix}-`)
  );
}

/**
 * Selects the best writable GATT characteristic for LED control, prioritizing:
 * 1) Exact protocol service + write characteristic UUID
 * 2) Any writable characteristic in the matched protocol service
 * 3) Any writable characteristic in a non-standard vendor service (preferring writeWithoutResponse)
 * 4) Last resort: any writable characteristic
 */
export function pickBestWritableCharacteristic<T extends CharacteristicCandidate>(
  discovered: T[],
  detectedProtocol: BleProtocolId
): T | null {
  const writable = discovered.filter((d) => d.canWriteWithoutResponse || d.canWrite);
  if (writable.length === 0) return null;

  const preferred = BLE_PROTOCOLS[detectedProtocol];
  const prefSvc = preferred.serviceUuid.toLowerCase();
  const prefChar = preferred.writeCharUuid.toLowerCase();

  const exact = writable.find(
    (d) =>
      d.serviceUuid.toLowerCase() === prefSvc &&
      d.characteristicUuid.toLowerCase() === prefChar
  );
  if (exact) return exact;

  const sameService = writable.filter((d) => d.serviceUuid.toLowerCase() === prefSvc);
  if (sameService.length > 0) {
    return sameService.find((d) => d.canWriteWithoutResponse) ?? sameService[0];
  }

  const vendorWritable = writable.filter((d) => !isStandardNonLedService(d.serviceUuid));
  if (vendorWritable.length > 0) {
    return vendorWritable.find((d) => d.canWriteWithoutResponse) ?? vendorWritable[0];
  }

  return writable.find((d) => d.canWriteWithoutResponse) ?? writable[0];
}

/**
 * Selects a safe notify characteristic for optional chip handshakes,
 * preferring the active LED service and avoiding Generic Attribute (0x1801).
 */
export function pickBestNotifyCharacteristic<T extends CharacteristicCandidate>(
  discovered: T[],
  chosenWrite: T | null
): T | null {
  const notifiable = discovered.filter(
    (d) => d.canNotify && !isStandardNonLedService(d.serviceUuid)
  );
  if (notifiable.length === 0) return null;

  if (chosenWrite) {
    const sameSvc = notifiable.find(
      (d) => d.serviceUuid.toLowerCase() === chosenWrite.serviceUuid.toLowerCase()
    );
    if (sameSvc) return sameSvc;
  }

  return notifiable[0];
}

export interface AlarmValidationResult {
  valid: boolean;
  errorKey?: 'invalid_time' | 'empty_label';
}

export function validateAlarmInput(time: string, label: string): AlarmValidationResult {
  if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(time.trim())) {
    return { valid: false, errorKey: 'invalid_time' };
  }
  if (label.trim().length === 0) {
    return { valid: false, errorKey: 'empty_label' };
  }
  return { valid: true };
}
