import { clamp, RgbColor } from './colorMath';

export type BleProtocolId = 'elk_bledom' | 'happy_lighting' | 'magic_led' | 'custom';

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
  '0000fff0-0000-1000-8000-00805f9b34fb',
  '0000ffd5-0000-1000-8000-00805f9b34fb',
  '0000ffe5-0000-1000-8000-00805f9b34fb',
  '0000ffe0-0000-1000-8000-00805f9b34fb',
  '0000ae00-0000-1000-8000-00805f9b34fb',
  '0000ae01-0000-1000-8000-00805f9b34fb',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000ffb0-0000-1000-8000-00805f9b34fb',
  '0000180a-0000-1000-8000-00805f9b34fb',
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
  return new Uint8Array([0x7e, 0x00, 0x03, scene.elkModeByte, 0x03, 0x00, 0x00, 0x00, 0xef]);
}

export function encodeSpeedPacket(protocol: BleProtocolId, speedPercent: number): Uint8Array {
  const speed = Math.round(clamp(speedPercent, 1, 100));
  if (protocol === 'happy_lighting' || protocol === 'magic_led') {
    const delay = Math.round(clamp(32 - (speed / 100) * 31, 1, 31));
    return new Uint8Array([0xbb, 0x25, delay, 0x44]);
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
  if (lower.some((u) => u.includes('ffd5'))) return 'happy_lighting';
  if (lower.some((u) => u.includes('ffe5') || u.includes('ffe0'))) return 'magic_led';
  return 'custom';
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
