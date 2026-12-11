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

export interface BleConnectionSnapshot {
  supported: boolean;
  status: 'disconnected' | 'connecting' | 'connected';
  deviceName: string | null;
  deviceId: string | null;
  detectedProtocol: BleProtocolId;
  activeServiceUuid: string | null;
  activeCharUuid: string | null;
  discovered: DiscoveredCharacteristic[];
  errorMessage: string | null;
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
    const nav = navigator as NavigatorWithBluetooth;
    if (!nav.bluetooth) {
      throw new Error('WEB_BLUETOOTH_UNSUPPORTED');
    }

    const services = Array.from(
      new Set([
        ...OPTIONAL_BLE_SERVICES,
        ...customServices.map((s) => s.trim().toLowerCase()).filter(Boolean),
      ])
    );

    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: services,
    });

    if (!device.gatt) {
      throw new Error('GATT_UNAVAILABLE');
    }

    const server = await device.gatt.connect();
    const primaryServices = await server.getPrimaryServices();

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
          this.charMap.set(`${service.uuid.toLowerCase()}::${char.uuid.toLowerCase()}`, char);
        }
      } catch {
        // Some generic GAP/GATT services restrict characteristic enumeration
      }
    }

    const detectedProtocol = detectProtocolFromServices(serviceUuids);
    const preferred = BLE_PROTOCOLS[detectedProtocol];

    // Pick best matching writable characteristic
    let chosenChar: WebBleCharacteristic | null = null;
    let chosenServiceUuid: string | null = null;
    let chosenCharUuid: string | null = null;

    const exactKey = `${preferred.serviceUuid.toLowerCase()}::${preferred.writeCharUuid.toLowerCase()}`;
    if (this.charMap.has(exactKey)) {
      chosenChar = this.charMap.get(exactKey)!;
      chosenServiceUuid = preferred.serviceUuid;
      chosenCharUuid = preferred.writeCharUuid;
    } else {
      const firstWritable = discovered.find((d) => d.canWriteWithoutResponse || d.canWrite);
      if (firstWritable) {
        chosenChar =
          this.charMap.get(
            `${firstWritable.serviceUuid.toLowerCase()}::${firstWritable.characteristicUuid.toLowerCase()}`
          ) ?? null;
        chosenServiceUuid = firstWritable.serviceUuid;
        chosenCharUuid = firstWritable.characteristicUuid;
      }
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
      deviceName: device.name || 'Bluetooth Lamp',
      deviceId: device.id,
      detectedProtocol,
      activeServiceUuid: chosenServiceUuid,
      activeCharUuid: chosenCharUuid,
      discovered,
      errorMessage: null,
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
    // Queue writes sequentially so GATT doesn't throw "operation already in progress"
    const payload = new Uint8Array(bytes);
    let ok = false;
    this.writeChain = this.writeChain
      .catch(() => undefined)
      .then(async () => {
        if (!this.device?.gatt?.connected) return;
        if (char.properties.writeWithoutResponse && char.writeValueWithoutResponse) {
          await char.writeValueWithoutResponse(payload);
        } else {
          await char.writeValue(payload);
        }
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
