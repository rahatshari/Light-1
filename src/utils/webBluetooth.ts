import {
  BLE_PROTOCOLS,
  BleProtocolId,
  detectProtocolFromServices,
  OPTIONAL_BLE_SERVICES,
} from './bleProtocols';

export interface DiscoveredCharacteristic {
  serviceUuid: string;
  characteristicUuid: string;
  canWrite: boolean;
  canWriteWithoutResponse: boolean;
  canNotify: boolean;
}

export type BleErrorCode =
  | 'UNSUPPORTED_BROWSER'
  | 'USER_CANCELLED'
  | 'GATT_CONNECT_FAILED'
  | 'NO_MATCHING_SERVICES'
  | 'NO_WRITABLE_CHAR'
  | 'SECURITY_BLOCKED'
  | 'WRITE_FAILED'
  | 'UNKNOWN';

export interface BleConnectionSnapshot {
  supported: boolean;
  status: 'disconnected' | 'connecting' | 'connected';
  deviceName: string | null;
  deviceId: string | null;
  detectedProtocol: BleProtocolId;
  activeServiceUuid: string | null;
  activeCharUuid: string | null;
  discovered: DiscoveredCharacteristic[];
  errorCode: BleErrorCode | null;
  errorMessage: string | null;
  diagnosticLogs: string[];
}

// Minimal Web Bluetooth type declarations for strict TypeScript builds
interface WebBleCharacteristic {
  uuid: string;
  properties: {
    write: boolean;
    writeWithoutResponse: boolean;
    notify: boolean;
  };
  writeValue(value: BufferSource): Promise<void>;
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
}

interface WebBleService {
  uuid: string;
  getCharacteristics(): Promise<WebBleCharacteristic[]>;
}

interface WebBleServer {
  connected: boolean;
  connect(): Promise<WebBleServer>;
  disconnect(): void;
  getPrimaryServices(): Promise<WebBleService[]>;
}

interface WebBleDevice {
  id: string;
  name?: string;
  gatt?: WebBleServer;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    requestDevice(options: {
      acceptAllDevices: boolean;
      optionalServices: string[];
    }): Promise<WebBleDevice>;
  };
}

export function isWebBluetoothSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  return Boolean((navigator as NavigatorWithBluetooth).bluetooth);
}

export function classifyBluetoothError(err: unknown): {
  code: BleErrorCode;
  rawMessage: string;
} {
  if (err instanceof Error && err.message === 'WEB_BLUETOOTH_UNSUPPORTED') {
    return { code: 'UNSUPPORTED_BROWSER', rawMessage: err.message };
  }
  const name = err instanceof DOMException ? err.name : err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const lower = msg.toLowerCase();

  if (name === 'NotFoundError' && lower.includes('cancel')) {
    return { code: 'USER_CANCELLED', rawMessage: msg };
  }
  if (name === 'NotFoundError' && lower.includes('no services')) {
    return { code: 'NO_MATCHING_SERVICES', rawMessage: msg };
  }
  if (name === 'NotFoundError') {
    return { code: 'USER_CANCELLED', rawMessage: msg };
  }
  if (name === 'SecurityError' || name === 'NotAllowedError') {
    return { code: 'SECURITY_BLOCKED', rawMessage: msg };
  }
  if (
    name === 'NetworkError' ||
    lower.includes('gatt') ||
    lower.includes('connect') ||
    lower.includes('disconnected')
  ) {
    return { code: 'GATT_CONNECT_FAILED', rawMessage: msg };
  }
  return { code: 'UNKNOWN', rawMessage: msg };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export class LampBluetoothClient {
  private device: WebBleDevice | null = null;
  private writeChar: WebBleCharacteristic | null = null;
  private charMap = new Map<string, WebBleCharacteristic>();
  private writeChain: Promise<void> = Promise.resolve();
  private onDisconnectCallback: (() => void) | null = null;
  private boundDisconnectHandler: (() => void) | null = null;

  public async connect(
    customServices: string[] = [],
    onDisconnect?: () => void
  ): Promise<BleConnectionSnapshot> {
    const logs: string[] = [];
    const nav = navigator as NavigatorWithBluetooth;
    if (!nav.bluetooth) {
      logs.push('Web Bluetooth API unavailable in this browser.');
      throw Object.assign(new Error('WEB_BLUETOOTH_UNSUPPORTED'), { logs });
    }

    const services = Array.from(
      new Set([
        ...OPTIONAL_BLE_SERVICES,
        ...customServices.map((s) => s.trim().toLowerCase()).filter(Boolean),
      ])
    );

    logs.push(`Opening BLE device chooser (${services.length} lamp services enabled)...`);
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: services,
    });

    const deviceLabel = device.name || 'Unnamed BLE Device';
    logs.push(`Selected device: "${deviceLabel}"`);

    if (!device.gatt) {
      logs.push('Device does not expose a BLE GATT server (Classic Bluetooth only).');
      throw Object.assign(new Error('GATT Server unavailable on this device'), {
        logs,
        deviceName: deviceLabel,
      });
    }

    // Retry GATT connect up to 3 times (Android Chrome frequently drops attempt #1)
    let server: WebBleServer | null = null;
    let lastConnectError: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        logs.push(`Connecting GATT server (attempt ${attempt}/3)...`);
        server = await device.gatt.connect();
        if (server.connected) {
          logs.push('GATT connection established.');
          break;
        }
      } catch (err) {
        lastConnectError = err;
        const msg = err instanceof Error ? err.message : String(err);
        logs.push(`Attempt ${attempt} failed: ${msg}`);
        if (attempt < 3) {
          await delay(450);
        }
      }
    }

    if (!server || !server.connected) {
      throw Object.assign(
        lastConnectError instanceof Error
          ? lastConnectError
          : new Error('GATT connection failed after 3 attempts'),
        { logs, deviceName: deviceLabel }
      );
    }

    // Brief settle delay before service discovery for cheap BLE lamp chips
    await delay(250);

    let primaryServices: WebBleService[] = [];
    try {
      logs.push('Discovering primary GATT services...');
      primaryServices = await server.getPrimaryServices();
      logs.push(`Discovered ${primaryServices.length} accessible service(s).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logs.push(`Service discovery failed: ${msg}`);
      // Keep GATT connected snapshot with clear diagnostic error instead of throwing raw crash
      this.cleanupDeviceListeners();
      this.device = device;
      this.writeChar = null;
      this.charMap.clear();
      return {
        supported: true,
        status: 'connected',
        deviceName: deviceLabel,
        deviceId: device.id,
        detectedProtocol: 'custom',
        activeServiceUuid: null,
        activeCharUuid: null,
        discovered: [],
        errorCode: 'NO_MATCHING_SERVICES',
        errorMessage: msg,
        diagnosticLogs: logs,
      };
    }

    this.charMap.clear();
    const discovered: DiscoveredCharacteristic[] = [];
    const serviceUuids: string[] = [];

    for (const service of primaryServices) {
      serviceUuids.push(service.uuid);
      try {
        const chars = await service.getCharacteristics();
        for (const char of chars) {
          const entry: DiscoveredCharacteristic = {
            serviceUuid: service.uuid,
            characteristicUuid: char.uuid,
            canWrite: Boolean(char.properties.write),
            canWriteWithoutResponse: Boolean(char.properties.writeWithoutResponse),
            canNotify: Boolean(char.properties.notify),
          };
          discovered.push(entry);
          this.charMap.set(
            `${service.uuid.toLowerCase()}::${char.uuid.toLowerCase()}`,
            char
          );
        }
      } catch {
        logs.push(`Skipped restricted service ${service.uuid}`);
      }
    }

    const detectedProtocol = detectProtocolFromServices(serviceUuids);
    const preferred = BLE_PROTOCOLS[detectedProtocol];

    let chosenChar: WebBleCharacteristic | null = null;
    let chosenServiceUuid: string | null = null;
    let chosenCharUuid: string | null = null;

    const exactKey = `${preferred.serviceUuid.toLowerCase()}::${preferred.writeCharUuid.toLowerCase()}`;
    if (this.charMap.has(exactKey)) {
      chosenChar = this.charMap.get(exactKey)!;
      chosenServiceUuid = preferred.serviceUuid;
      chosenCharUuid = preferred.writeCharUuid;
    } else {
      const firstWritable = discovered.find(
        (d) => d.canWriteWithoutResponse || d.canWrite
      );
      if (firstWritable) {
        chosenChar =
          this.charMap.get(
            `${firstWritable.serviceUuid.toLowerCase()}::${firstWritable.characteristicUuid.toLowerCase()}`
          ) ?? null;
        chosenServiceUuid = firstWritable.serviceUuid;
        chosenCharUuid = firstWritable.characteristicUuid;
      }
    }

    if (chosenChar) {
      logs.push(
        `Matched protocol: ${preferred.name} (Write char: ${chosenCharUuid}).`
      );
    } else {
      logs.push(
        `Connected, but found 0 writable LED characteristics among ${discovered.length} characteristic(s).`
      );
    }

    this.cleanupDeviceListeners();
    this.device = device;
    this.writeChar = chosenChar;
    this.onDisconnectCallback = onDisconnect ?? null;
    this.boundDisconnectHandler = () => {
      this.writeChar = null;
      this.onDisconnectCallback?.();
    };
    this.device.addEventListener('gattserverdisconnected', this.boundDisconnectHandler);

    return {
      supported: true,
      status: 'connected',
      deviceName: deviceLabel,
      deviceId: device.id,
      detectedProtocol,
      activeServiceUuid: chosenServiceUuid,
      activeCharUuid: chosenCharUuid,
      discovered,
      errorCode: chosenChar ? null : 'NO_WRITABLE_CHAR',
      errorMessage: chosenChar
        ? null
        : 'No writable GATT characteristic found on this device.',
      diagnosticLogs: logs,
    };
  }

  public selectCharacteristic(serviceUuid: string, characteristicUuid: string): boolean {
    const key = `${serviceUuid.toLowerCase()}::${characteristicUuid.toLowerCase()}`;
    const char = this.charMap.get(key);
    if (!char) return false;
    this.writeChar = char;
    return true;
  }

  public isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.writeChar);
  }

  public async sendPacket(bytes: Uint8Array): Promise<boolean> {
    if (!this.writeChar || !this.device?.gatt?.connected) {
      return false;
    }

    const char = this.writeChar;
    const payload = new Uint8Array(bytes);
    let ok = false;
    this.writeChain = this.writeChain
      .catch(() => undefined)
      .then(async () => {
        if (!this.device?.gatt?.connected) return;
        if (char.properties.writeWithoutResponse && char.writeValueWithoutResponse) {
          try {
            await char.writeValueWithoutResponse(payload);
            ok = true;
            return;
          } catch {
            // Fall back to writeValue if chip rejects writeWithoutResponse
          }
        }
        await char.writeValue(payload);
        ok = true;
      });

    await this.writeChain;
    return ok;
  }

  public disconnect(): void {
    this.cleanupDeviceListeners();
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.device = null;
    this.writeChar = null;
    this.charMap.clear();
  }

  private cleanupDeviceListeners(): void {
    if (this.device && this.boundDisconnectHandler) {
      this.device.removeEventListener('gattserverdisconnected', this.boundDisconnectHandler);
    }
    this.boundDisconnectHandler = null;
  }
}
