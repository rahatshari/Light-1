import { Capacitor } from '@capacitor/core';
import {
  BleClient,
  BleDevice,
  BleService,
  ScanMode,
} from '@capacitor-community/bluetooth-le';
import {
  BLE_PROTOCOLS,
  BleProtocolId,
  detectProtocolFromServices,
  OPTIONAL_BLE_SERVICES,
  pickBestNotifyCharacteristic,
  pickBestWritableCharacteristic,
} from './bleProtocols';
import {
  mergeAndSortScannedDevices,
  ScannedBleDevice,
} from './bleScanUtils';

export interface NativeBleEnvironmentStatus {
  permissionGranted: boolean;
  bluetoothEnabled: boolean;
  locationEnabled: boolean;
  errorMessage: string | null;
}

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
  canQuickReconnect: boolean;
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
  writeValueWithResponse?(value: BufferSource): Promise<void>;
  writeValueWithoutResponse?(value: BufferSource): Promise<void>;
  startNotifications?(): Promise<WebBleCharacteristic>;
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
  getPrimaryService(service: string): Promise<WebBleService>;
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

export function isNativeBluetoothPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export function isWebBluetoothSupported(): boolean {
  if (Capacitor.isNativePlatform()) return true;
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

  if (
    (name === 'NotFoundError' && lower.includes('cancel')) ||
    lower.includes('cancel') ||
    lower.includes('no device selected')
  ) {
    return { code: 'USER_CANCELLED', rawMessage: msg };
  }
  if (name === 'NotFoundError' && lower.includes('no services')) {
    return { code: 'NO_MATCHING_SERVICES', rawMessage: msg };
  }
  if (name === 'NotFoundError') {
    return { code: 'USER_CANCELLED', rawMessage: msg };
  }
  if (
    name === 'SecurityError' ||
    name === 'NotAllowedError' ||
    lower.includes('permission') ||
    lower.includes('denied') ||
    lower.includes('bluetooth is not enabled') ||
    lower.includes('location')
  ) {
    return { code: 'SECURITY_BLOCKED', rawMessage: msg };
  }
  if (
    name === 'NetworkError' ||
    lower.includes('gatt') ||
    lower.includes('connect') ||
    lower.includes('disconnected') ||
    lower.includes('timeout')
  ) {
    return { code: 'GATT_CONNECT_FAILED', rawMessage: msg };
  }
  return { code: 'UNKNOWN', rawMessage: msg };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer = 0;
  return Promise.race([
    promise.finally(() => window.clearTimeout(timer)),
    new Promise<T>((_, reject) => {
      timer = window.setTimeout(
        () => reject(new Error(`${label} timed out after ${ms}ms`)),
        ms
      );
    }),
  ]);
}

export class LampBluetoothClient {
  private device: WebBleDevice | null = null;
  private lastSelectedDevice: WebBleDevice | null = null;
  private lastServicesList: string[] = OPTIONAL_BLE_SERVICES;
  private writeChar: WebBleCharacteristic | null = null;
  private charMap = new Map<string, WebBleCharacteristic>();
  private writeChain: Promise<void> = Promise.resolve();
  private onDisconnectCallback: (() => void) | null = null;
  private boundDisconnectHandler: (() => void) | null = null;

  // Native Capacitor Android/iOS BLE state
  private nativeInitialized = false;
  private nativeDevice: BleDevice | null = null;
  private lastNativeDevice: BleDevice | null = null;
  private nativeConnected = false;
  private nativeActiveChar: DiscoveredCharacteristic | null = null;
  private nativeCharMap = new Map<string, DiscoveredCharacteristic>();

  public hasLastDevice(): boolean {
    return Boolean(this.lastSelectedDevice || this.lastNativeDevice);
  }

  public async connect(
    customServices: string[] = [],
    onDisconnect?: () => void
  ): Promise<BleConnectionSnapshot> {
    if (Capacitor.isNativePlatform()) {
      return this.connectNative(onDisconnect);
    }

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
    this.lastServicesList = services;

    logs.push(`Opening BLE device chooser (${services.length} lamp services enabled)...`);
    const device = await nav.bluetooth.requestDevice({
      acceptAllDevices: true,
      optionalServices: services,
    });

    this.lastSelectedDevice = device;
    return this.connectToDevice(device, services, logs, onDisconnect);
  }

  public async reconnectLastDevice(
    onDisconnect?: () => void
  ): Promise<BleConnectionSnapshot> {
    if (Capacitor.isNativePlatform()) {
      if (!this.lastNativeDevice) {
        throw new Error('NO_PREVIOUS_DEVICE');
      }
      const logs = [
        `Retrying native Android BLE connection to "${this.lastNativeDevice.name || this.lastNativeDevice.deviceId}"...`,
      ];
      return this.connectToNativeDevice(this.lastNativeDevice, logs, onDisconnect);
    }

    if (!this.lastSelectedDevice) {
      throw new Error('NO_PREVIOUS_DEVICE');
    }
    const logs = [
      `Retrying direct GATT connection to "${this.lastSelectedDevice.name || 'Unnamed BLE Device'}"...`,
    ];
    return this.connectToDevice(
      this.lastSelectedDevice,
      this.lastServicesList,
      logs,
      onDisconnect
    );
  }

  private async ensureNativeInitialized(): Promise<void> {
    if (this.nativeInitialized) return;
    try {
      // Android 12+ with neverForLocation manifest flag does not require GPS/Location
      await BleClient.initialize({ androidNeverForLocation: true });
      this.nativeInitialized = true;
    } catch {
      // Fallback for older Android or builds requiring location permission
      await BleClient.initialize({ androidNeverForLocation: false });
      this.nativeInitialized = true;
    }
  }

  public async getNativeEnvironmentStatus(): Promise<NativeBleEnvironmentStatus> {
    if (!Capacitor.isNativePlatform()) {
      return {
        permissionGranted: true,
        bluetoothEnabled: true,
        locationEnabled: true,
        errorMessage: null,
      };
    }

    try {
      await this.ensureNativeInitialized();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err ?? 'Permission denied');
      return {
        permissionGranted: false,
        bluetoothEnabled: false,
        locationEnabled: false,
        errorMessage: msg,
      };
    }

    let bluetoothEnabled = true;
    let locationEnabled = true;

    try {
      bluetoothEnabled = await BleClient.isEnabled();
    } catch {
      bluetoothEnabled = true;
    }

    try {
      locationEnabled = await BleClient.isLocationEnabled();
    } catch {
      locationEnabled = true;
    }

    return {
      permissionGranted: true,
      bluetoothEnabled,
      locationEnabled,
      errorMessage: null,
    };
  }

  public async requestEnableNativeBluetooth(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    await this.ensureNativeInitialized();
    await BleClient.requestEnable();
  }

  public async openNativeLocationSettings(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    await BleClient.openLocationSettings();
  }

  public async openNativeBluetoothSettings(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    await BleClient.openBluetoothSettings();
  }

  public async openNativeAppSettings(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    await BleClient.openAppSettings();
  }

  public async getNativeKnownDevices(): Promise<ScannedBleDevice[]> {
    if (!Capacitor.isNativePlatform()) return [];
    await this.ensureNativeInitialized();

    let results: ScannedBleDevice[] = [];
    const now = Date.now();

    try {
      const bonded = await BleClient.getBondedDevices();
      for (const dev of bonded) {
        results = mergeAndSortScannedDevices(results, {
          deviceId: dev.deviceId,
          name: dev.name ?? null,
          rssi: null,
          source: 'bonded',
          uuids: dev.uuids ?? [],
          lastSeenAt: now,
        });
      }
    } catch {
      // Some Android versions may restrict bonded lookup if BLUETOOTH_CONNECT is missing
    }

    try {
      const connected = await BleClient.getConnectedDevices([]);
      for (const dev of connected) {
        results = mergeAndSortScannedDevices(results, {
          deviceId: dev.deviceId,
          name: dev.name ?? null,
          rssi: null,
          source: 'connected',
          uuids: dev.uuids ?? [],
          lastSeenAt: now,
        });
      }
    } catch {
      // Optional connected list
    }

    return results;
  }

  public async startNativeScan(
    onDeviceFound: (device: ScannedBleDevice) => void
  ): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    await this.ensureNativeInitialized();
    try {
      await BleClient.stopLEScan();
    } catch {
      // No active scan to stop
    }

    await BleClient.requestLEScan(
      {
        allowDuplicates: true,
        scanMode: ScanMode.SCAN_MODE_LOW_LATENCY,
      },
      (result) => {
        onDeviceFound({
          deviceId: result.device.deviceId,
          name: result.localName || result.device.name || null,
          rssi: typeof result.rssi === 'number' ? result.rssi : null,
          source: 'scan',
          uuids: result.uuids ?? result.device.uuids ?? [],
          lastSeenAt: Date.now(),
        });
      }
    );
  }

  public async stopNativeScan(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await BleClient.stopLEScan();
    } catch {
      // Ignore if already stopped
    }
  }

  public async connectNativeById(
    device: { deviceId: string; name?: string | null },
    onDisconnect?: () => void
  ): Promise<BleConnectionSnapshot> {
    const logs: string[] = [];
    await this.ensureNativeInitialized();
    await this.stopNativeScan();
    // Brief pause after stopping BLE scan avoids Android GATT status 133 collisions
    await delay(250);

    const bleDev: BleDevice = {
      deviceId: device.deviceId,
      name: device.name ?? undefined,
    };
    this.lastNativeDevice = bleDev;
    logs.push(`Selected device from in-app scanner: "${bleDev.name || bleDev.deviceId}"`);
    return this.connectToNativeDevice(bleDev, logs, onDisconnect);
  }

  private async connectNative(
    onDisconnect?: () => void
  ): Promise<BleConnectionSnapshot> {
    const logs: string[] = [];
    logs.push('Initializing native Android Bluetooth LE...');
    await this.ensureNativeInitialized();

    try {
      const enabled = await BleClient.isEnabled();
      if (!enabled) {
        logs.push('Bluetooth is off; requesting system Bluetooth enable...');
        await BleClient.requestEnable();
      }
    } catch {
      // Ignore if platform does not support programmatic enable prompt
    }

    try {
      await BleClient.setDisplayStrings({
        scanning: 'G-Lamp BLE খুঁজছে...',
        cancel: 'বাতিল',
        availableDevices: 'কাছাকাছি BLE ডিভাইস',
        noDeviceFound: 'কোনো BLE ডিভাইস পাওয়া যায়নি',
      });
    } catch {
      // Optional display string customization
    }

    logs.push('Opening native Android BLE device picker...');
    const device = await BleClient.requestDevice({
      allowDuplicates: false,
      scanMode: ScanMode.SCAN_MODE_LOW_LATENCY,
    });

    this.lastNativeDevice = device;
    return this.connectToNativeDevice(device, logs, onDisconnect);
  }

  private async connectToNativeDevice(
    device: BleDevice,
    logs: string[],
    onDisconnect?: () => void
  ): Promise<BleConnectionSnapshot> {
    const deviceLabel = device.name || device.deviceId || 'BLE Lamp';
    logs.push(`Target native BLE device: "${deviceLabel}" (${device.deviceId})`);

    // Ensure clean GATT state before connecting
    if (this.nativeDevice && this.nativeDevice.deviceId !== device.deviceId) {
      try {
        await BleClient.disconnect(this.nativeDevice.deviceId);
      } catch {
        // Ignore stale disconnect error
      }
    }

    let connected = false;
    let lastConnectError: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        if (attempt > 1 || this.nativeDevice?.deviceId === device.deviceId) {
          try {
            await BleClient.disconnect(device.deviceId);
            await delay(250);
          } catch {
            // Device not previously connected
          }
        }
        logs.push(`Connecting native GATT (attempt ${attempt}/3)...`);
        await BleClient.connect(
          device.deviceId,
          () => {
            this.nativeConnected = false;
            this.nativeActiveChar = null;
            this.onDisconnectCallback?.();
          },
          { timeout: 15000, skipDescriptorDiscovery: true }
        );
        connected = true;
        logs.push('Native Android GATT connection established.');
        break;
      } catch (err) {
        lastConnectError = err;
        const msg = err instanceof Error ? err.message : String(err);
        logs.push(`Attempt ${attempt} failed: ${msg}`);
        if (attempt < 3) {
          await delay(600);
        }
      }
    }

    if (!connected) {
      throw Object.assign(
        lastConnectError instanceof Error
          ? lastConnectError
          : new Error('Native GATT connection failed after 3 attempts'),
        { logs, deviceName: deviceLabel }
      );
    }

    await delay(300);

    logs.push('Discovering all native GATT services...');
    let nativeServices: BleService[] = await withTimeout(
      BleClient.getServices(device.deviceId),
      8000,
      'getServices'
    );
    if (nativeServices.length === 0) {
      logs.push('Initial service cache empty; refreshing Android GATT cache...');
      try {
        await withTimeout(
          BleClient.discoverServices(device.deviceId),
          8000,
          'discoverServices'
        );
        nativeServices = await withTimeout(
          BleClient.getServices(device.deviceId),
          8000,
          'getServices'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        logs.push(`GATT cache refresh failed: ${msg}`);
      }
    }
    logs.push(`Discovered ${nativeServices.length} GATT service(s).`);

    this.nativeCharMap.clear();
    const discovered: DiscoveredCharacteristic[] = [];
    const serviceUuids: string[] = [];

    for (const service of nativeServices) {
      serviceUuids.push(service.uuid);
      for (const char of service.characteristics) {
        const entry: DiscoveredCharacteristic = {
          serviceUuid: service.uuid,
          characteristicUuid: char.uuid,
          canWrite: Boolean(char.properties.write),
          canWriteWithoutResponse: Boolean(char.properties.writeWithoutResponse),
          canNotify: Boolean(char.properties.notify),
        };
        discovered.push(entry);
        this.nativeCharMap.set(
          `${service.uuid.toLowerCase()}::${char.uuid.toLowerCase()}`,
          entry
        );
      }
    }

    const detectedProtocol = detectProtocolFromServices(serviceUuids);
    const preferred = BLE_PROTOCOLS[detectedProtocol];
    const chosenEntry = pickBestWritableCharacteristic(discovered, detectedProtocol);

    const notifyTarget = pickBestNotifyCharacteristic(discovered, chosenEntry);
    if (notifyTarget) {
      try {
        await withTimeout(
          BleClient.startNotifications(
            device.deviceId,
            notifyTarget.serviceUuid,
            notifyTarget.characteristicUuid,
            () => undefined
          ),
          2500,
          'startNotifications'
        );
        logs.push(`Enabled notifications on ${notifyTarget.characteristicUuid}`);
      } catch {
        // Optional handshake; safe to continue
      }
    }

    if (chosenEntry) {
      logs.push(
        `Matched protocol: ${preferred.name} (Write char: ${chosenEntry.characteristicUuid}).`
      );
    } else {
      logs.push(
        `Connected, but found 0 writable LED characteristics among ${discovered.length} characteristic(s).`
      );
    }

    this.nativeDevice = device;
    this.nativeConnected = true;
    this.nativeActiveChar = chosenEntry;
    this.onDisconnectCallback = onDisconnect ?? null;

    return {
      supported: true,
      status: 'connected',
      deviceName: deviceLabel,
      deviceId: device.deviceId,
      canQuickReconnect: true,
      detectedProtocol,
      activeServiceUuid: chosenEntry?.serviceUuid ?? null,
      activeCharUuid: chosenEntry?.characteristicUuid ?? null,
      discovered,
      errorCode: chosenEntry
        ? null
        : discovered.length === 0
          ? 'NO_MATCHING_SERVICES'
          : 'NO_WRITABLE_CHAR',
      errorMessage: chosenEntry
        ? null
        : 'No writable GATT characteristic found on this device.',
      diagnosticLogs: logs,
    };
  }

  private async connectToDevice(
    device: WebBleDevice,
    services: string[],
    logs: string[],
    onDisconnect?: () => void
  ): Promise<BleConnectionSnapshot> {
    const deviceLabel = device.name || 'Unnamed BLE Device';
    logs.push(`Target device: "${deviceLabel}"`);

    if (!device.gatt) {
      logs.push('Device has no BLE GATT server (Bluetooth Classic Audio only).');
      throw Object.assign(new Error('GATT Server unavailable on this device'), {
        logs,
        deviceName: deviceLabel,
      });
    }

    // Reset any stale Android GATT socket before connecting, then retry up to 3 times
    let server: WebBleServer | null = null;
    let lastConnectError: unknown = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        if (device.gatt.connected) {
          device.gatt.disconnect();
          await delay(250);
        }
        logs.push(`Connecting GATT server (attempt ${attempt}/3)...`);
        server = await withTimeout(device.gatt.connect(), 8000, 'GATT connect');
        if (server.connected) {
          logs.push('GATT connection established.');
          break;
        }
      } catch (err) {
        lastConnectError = err;
        const msg = err instanceof Error ? err.message : String(err);
        logs.push(`Attempt ${attempt} failed: ${msg}`);
        try {
          device.gatt.disconnect();
        } catch {
          // Ignore disconnect cleanup errors
        }
        if (attempt < 3) {
          await delay(550);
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

    // Settle pause so low-power BLE chips finish exchanging MTU/connection parameters
    await delay(350);

    let primaryServices: WebBleService[] = [];
    try {
      logs.push('Discovering primary GATT services...');
      primaryServices = await withTimeout(
        server.getPrimaryServices(),
        6000,
        'getPrimaryServices'
      );
      logs.push(`getPrimaryServices() returned ${primaryServices.length} service(s).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logs.push(`Full service scan failed (${msg}); probing known LED UUIDs individually...`);
    }

    // Fallback: probe high-priority lamp UUIDs directly when bulk discovery returns 0
    if (primaryServices.length === 0) {
      const priorityUuids = services.slice(0, 26);
      for (const uuid of priorityUuids) {
        if (!server.connected) break;
        try {
          const svc = await server.getPrimaryService(uuid);
          primaryServices.push(svc);
          logs.push(`Direct probe matched service: ${svc.uuid}`);
        } catch {
          // Service not present on device
        }
      }
    }

    if (primaryServices.length === 0) {
      logs.push('No accessible BLE LED services found on this device.');
      this.cleanupDeviceListeners();
      this.device = device;
      this.writeChar = null;
      this.charMap.clear();
      return {
        supported: true,
        status: 'connected',
        deviceName: deviceLabel,
        deviceId: device.id,
        canQuickReconnect: true,
        detectedProtocol: 'custom',
        activeServiceUuid: null,
        activeCharUuid: null,
        discovered: [],
        errorCode: 'NO_MATCHING_SERVICES',
        errorMessage: 'No known LED service UUIDs exposed on this GATT server.',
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

    const chosenEntry = pickBestWritableCharacteristic(discovered, detectedProtocol);
    const chosenServiceUuid = chosenEntry?.serviceUuid ?? null;
    const chosenCharUuid = chosenEntry?.characteristicUuid ?? null;
    const chosenChar = chosenEntry
      ? this.charMap.get(
          `${chosenEntry.serviceUuid.toLowerCase()}::${chosenEntry.characteristicUuid.toLowerCase()}`
        ) ?? null
      : null;

    // Subscribe to a vendor notify characteristic (required by some JieLi/Beken/SmartLight chips)
    const notifyEntry = pickBestNotifyCharacteristic(discovered, chosenEntry);
    const notifyChar = notifyEntry
      ? this.charMap.get(
          `${notifyEntry.serviceUuid.toLowerCase()}::${notifyEntry.characteristicUuid.toLowerCase()}`
        )
      : undefined;
    if (notifyChar?.startNotifications) {
      try {
        await withTimeout(notifyChar.startNotifications(), 2500, 'startNotifications');
        logs.push(`Enabled notifications on ${notifyChar.uuid}`);
      } catch {
        // Optional handshake; safe to ignore if chip rejects CCCD write
      }
    }

    if (chosenChar) {
      logs.push(`Matched protocol: ${preferred.name} (Write char: ${chosenCharUuid}).`);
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
      canQuickReconnect: true,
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
    if (Capacitor.isNativePlatform()) {
      const entry = this.nativeCharMap.get(key);
      if (!entry) return false;
      this.nativeActiveChar = entry;
      return true;
    }
    const char = this.charMap.get(key);
    if (!char) return false;
    this.writeChar = char;
    return true;
  }

  public isConnected(): boolean {
    if (Capacitor.isNativePlatform()) {
      return Boolean(this.nativeDevice && this.nativeConnected && this.nativeActiveChar);
    }
    return Boolean(this.device?.gatt?.connected && this.writeChar);
  }

  public async sendPacket(bytes: Uint8Array): Promise<boolean> {
    if (Capacitor.isNativePlatform()) {
      if (!this.nativeDevice || !this.nativeConnected || !this.nativeActiveChar) {
        return false;
      }
      const deviceId = this.nativeDevice.deviceId;
      const target = this.nativeActiveChar;
      const payload = new Uint8Array(bytes);
      const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength);
      let ok = false;

      this.writeChain = this.writeChain
        .catch(() => undefined)
        .then(async () => {
          if (!this.nativeConnected || !this.nativeDevice) return;
          if (target.canWriteWithoutResponse) {
            try {
              await BleClient.writeWithoutResponse(
                deviceId,
                target.serviceUuid,
                target.characteristicUuid,
                view
              );
              ok = true;
              return;
            } catch {
              // Fall back to write with response
            }
          }
          await BleClient.write(
            deviceId,
            target.serviceUuid,
            target.characteristicUuid,
            view
          );
          ok = true;
        });

      await this.writeChain;
      return ok;
    }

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
            // Fall back to writeWithResponse / writeValue
          }
        }
        if (char.writeValueWithResponse) {
          try {
            await char.writeValueWithResponse(payload);
            ok = true;
            return;
          } catch {
            // Fall back to legacy writeValue
          }
        }
        await char.writeValue(payload);
        ok = true;
      });

    await this.writeChain;
    return ok;
  }

  public disconnect(): void {
    if (Capacitor.isNativePlatform()) {
      const id = this.nativeDevice?.deviceId;
      this.nativeConnected = false;
      this.nativeDevice = null;
      this.nativeActiveChar = null;
      this.nativeCharMap.clear();
      if (id) {
        BleClient.disconnect(id).catch(() => undefined);
      }
      return;
    }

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
