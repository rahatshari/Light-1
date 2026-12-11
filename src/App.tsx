import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlarmClock,
  AudioLines,
  Bluetooth,
  BluetoothConnected,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import { GLampTwin } from './components/GLampTwin';
import {
  ColorPreset,
  DEFAULT_COLOR_PRESETS,
  LightControlPanel,
} from './components/LightControlPanel';
import { ScenesPanel } from './components/ScenesPanel';
import { MusicPaletteId, MusicSyncPanel } from './components/MusicSyncPanel';
import { LampAlarm, SchedulePanel } from './components/SchedulePanel';
import { BluetoothSetupPanel } from './components/BluetoothSetupPanel';
import { BluetoothScannerModal } from './components/BluetoothScannerModal';
import {
  BLE_PROTOCOLS,
  BleProtocolId,
  encodeBrightnessPacket,
  encodeColorPacket,
  encodePowerPacket,
  encodeScenePacket,
  encodeSpeedPacket,
  encodeTimeSyncPacket,
  formatBytesHex,
  LightingScene,
  SceneId,
} from './utils/bleProtocols';
import { ScannedBleDevice } from './utils/bleScanUtils';
import { hexToRgb, RgbColor } from './utils/colorMath';
import { COPY, Language } from './utils/i18n';
import {
  BleConnectionSnapshot,
  classifyBluetoothError,
  isNativeBluetoothPlatform,
  isWebBluetoothSupported,
  LampBluetoothClient,
} from './utils/webBluetooth';

type ActiveTab = 'light' | 'scenes' | 'music' | 'schedule' | 'setup';

interface PersistedLampState {
  lang: Language;
  isOn: boolean;
  color: RgbColor;
  brightness: number;
  kelvin: number;
  colorMode: 'rgb' | 'white';
  activeScene: SceneId;
  effectSpeed: number;
  clock24h: boolean;
  protocol: BleProtocolId;
  customServiceUuid: string;
  presets: ColorPreset[];
  alarms: LampAlarm[];
}

const STORAGE_KEY = 'glamp_controller_state_v1';

const DEFAULT_STATE: PersistedLampState = {
  lang: 'bn',
  isOn: true,
  color: { r: 255, g: 138, b: 61 },
  brightness: 82,
  kelvin: 3200,
  colorMode: 'rgb',
  activeScene: 'solid',
  effectSpeed: 50,
  clock24h: false,
  protocol: 'elk_bledom',
  customServiceUuid: '0000ae01-0000-1000-8000-00805f9b34fb',
  presets: DEFAULT_COLOR_PRESETS,
  alarms: [
    {
      id: 'default-sunrise',
      time: '06:30',
      label: 'সকালের সূর্যোদয়',
      colorHex: '#FF8A3D',
      enabled: true,
    },
  ],
};

function loadInitialState(): PersistedLampState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedLampState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
      presets:
        Array.isArray(parsed.presets) && parsed.presets.length > 0
          ? parsed.presets
          : DEFAULT_COLOR_PRESETS,
      alarms: Array.isArray(parsed.alarms) ? parsed.alarms : DEFAULT_STATE.alarms,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export default function App() {
  const [state, setState] = useState<PersistedLampState>(loadInitialState);
  const [activeTab, setActiveTab] = useState<ActiveTab>('light');

  // Music reactive ephemeral state
  const [musicMode, setMusicMode] = useState<'off' | 'mic' | 'demo'>('off');
  const [musicSensitivity, setMusicSensitivity] = useState(65);
  const [musicPalette, setMusicPalette] = useState<MusicPaletteId>('warm');
  const [musicLevel, setMusicLevel] = useState(0);
  const [musicColor, setMusicColor] = useState<RgbColor | null>(null);

  // Sleep countdown & clock sync feedback
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number | null>(null);
  const [lastClockSync, setLastClockSync] = useState<string | null>(null);

  // Real Web Bluetooth client & state
  const bleClientRef = useRef<LampBluetoothClient | null>(null);
  if (!bleClientRef.current) {
    bleClientRef.current = new LampBluetoothClient();
  }
  const lastMusicBleSendRef = useRef<number>(0);

  const [bleState, setBleState] = useState<BleConnectionSnapshot>(() => ({
    supported: isWebBluetoothSupported(),
    status: 'disconnected',
    deviceName: null,
    deviceId: null,
    canQuickReconnect: false,
    detectedProtocol: state.protocol,
    activeServiceUuid: null,
    activeCharUuid: null,
    discovered: [],
    errorCode: null,
    errorMessage: null,
    diagnosticLogs: [],
  }));
  const [autoTesting, setAutoTesting] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [connectingDeviceId, setConnectingDeviceId] = useState<string | null>(null);
  const [lastPacketHex, setLastPacketHex] = useState<string | null>(() =>
    formatBytesHex(encodeColorPacket(state.protocol, state.color))
  );

  const t = COPY[state.lang];

  // Persist user settings, presets, and alarms to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues in private browsing
    }
  }, [state]);

  // Keep HTML lang attribute aligned with selected language
  useEffect(() => {
    document.documentElement.lang = state.lang;
  }, [state.lang]);

  // Stop music sync loop cleanly when navigating away from Music tab
  useEffect(() => {
    if (activeTab !== 'music' && musicMode !== 'off') {
      setMusicMode('off');
      setMusicLevel(0);
      setMusicColor(null);
    }
  }, [activeTab, musicMode]);

  // Dispatch BLE packet if connected, and always record the real encoded packet
  const dispatchPacket = useCallback((bytes: Uint8Array) => {
    setLastPacketHex(formatBytesHex(bytes));
    if (bleClientRef.current?.isConnected()) {
      bleClientRef.current.sendPacket(bytes).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Write failed';
        setBleState((prev) => ({ ...prev, errorMessage: msg }));
      });
    }
  }, []);

  // Sleep timer countdown effect
  useEffect(() => {
    if (sleepSecondsLeft === null) return;
    if (sleepSecondsLeft <= 0) {
      setSleepSecondsLeft(null);
      setState((prev) => {
        dispatchPacket(encodePowerPacket(prev.protocol, false));
        return { ...prev, isOn: false };
      });
      return;
    }
    const id = window.setTimeout(() => {
      setSleepSecondsLeft((prev) => (prev !== null ? Math.max(0, prev - 1) : null));
    }, 1000);
    return () => window.clearTimeout(id);
  }, [sleepSecondsLeft, dispatchPacket]);

  // Trigger enabled alarms when local clock minute matches
  const lastTriggeredAlarmRef = useRef<string | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`;
      if (lastTriggeredAlarmRef.current === hhmm) return;

      const match = state.alarms.find((a) => a.enabled && a.time === hhmm);
      if (match) {
        lastTriggeredAlarmRef.current = hhmm;
        const wakeRgb = hexToRgb(match.colorHex) ?? { r: 255, g: 138, b: 61 };
        setState((prev) => ({
          ...prev,
          isOn: true,
          activeScene: 'solid',
          color: wakeRgb,
          brightness: 100,
        }));
        dispatchPacket(encodePowerPacket(state.protocol, true));
        dispatchPacket(encodeColorPacket(state.protocol, wakeRgb));
      }
    }, 10000);
    return () => window.clearInterval(id);
  }, [state.alarms, state.protocol, dispatchPacket]);

  // Direct Web Bluetooth picker (must be triggered directly from user click gesture)
  const startWebBluetoothConnect = async () => {
    if (!bleState.supported) {
      setActiveTab('setup');
      return;
    }

    setBleState((prev) => ({
      ...prev,
      status: 'connecting',
      errorCode: null,
      errorMessage: null,
      diagnosticLogs: ['Opening Bluetooth device chooser...'],
    }));
    try {
      const snapshot = await bleClientRef.current!.connect(
        state.customServiceUuid ? [state.customServiceUuid] : [],
        () => {
          setBleState((prev) => ({
            ...prev,
            status: 'disconnected',
            deviceName: null,
            activeServiceUuid: null,
            activeCharUuid: null,
          }));
        }
      );
      setBleState(snapshot);
      if (snapshot.detectedProtocol !== 'custom') {
        setState((prev) => ({ ...prev, protocol: snapshot.detectedProtocol }));
      }
      if (snapshot.errorCode) {
        setActiveTab('setup');
      }
    } catch (err: unknown) {
      const { code, rawMessage } = classifyBluetoothError(err);
      const extraLogs =
        typeof err === 'object' && err !== null && 'logs' in err && Array.isArray((err as { logs?: unknown }).logs)
          ? ((err as { logs: string[] }).logs)
          : [`Error (${code}): ${rawMessage}`];
      const failedName =
        typeof err === 'object' && err !== null && 'deviceName' in err && typeof (err as { deviceName?: unknown }).deviceName === 'string'
          ? (err as { deviceName: string }).deviceName
          : null;

      setBleState((prev) => ({
        ...prev,
        status: 'disconnected',
        deviceName: failedName ?? prev.deviceName,
        canQuickReconnect: bleClientRef.current?.hasLastDevice() ?? false,
        errorCode: code === 'USER_CANCELLED' ? null : code,
        errorMessage: code === 'USER_CANCELLED' ? null : rawMessage,
        diagnosticLogs: extraLogs,
      }));

      if (code !== 'USER_CANCELLED') {
        setActiveTab('setup');
      }
    }
  };

  // Connect to a device selected from the in-app Android native Bluetooth scanner modal
  const handleSelectNativeDevice = async (device: ScannedBleDevice) => {
    setConnectingDeviceId(device.deviceId);
    setBleState((prev) => ({
      ...prev,
      status: 'connecting',
      errorCode: null,
      errorMessage: null,
      diagnosticLogs: [
        `Connecting to "${device.name ?? device.deviceId}" (${device.source})...`,
      ],
    }));

    try {
      const snapshot = await bleClientRef.current!.connectNativeById(
        { deviceId: device.deviceId, name: device.name },
        () => {
          setBleState((prev) => ({
            ...prev,
            status: 'disconnected',
            deviceName: null,
            activeServiceUuid: null,
            activeCharUuid: null,
          }));
        }
      );
      setBleState(snapshot);
      setScannerOpen(false);
      if (snapshot.detectedProtocol !== 'custom') {
        setState((prev) => ({ ...prev, protocol: snapshot.detectedProtocol }));
      }
      if (snapshot.errorCode) {
        setActiveTab('setup');
      }
    } catch (err: unknown) {
      const { code, rawMessage } = classifyBluetoothError(err);
      const extraLogs =
        typeof err === 'object' && err !== null && 'logs' in err && Array.isArray((err as { logs?: unknown }).logs)
          ? ((err as { logs: string[] }).logs)
          : [`Error (${code}): ${rawMessage}`];

      setBleState((prev) => ({
        ...prev,
        status: 'disconnected',
        deviceName: device.name ?? device.deviceId,
        canQuickReconnect: bleClientRef.current?.hasLastDevice() ?? false,
        errorCode: code === 'USER_CANCELLED' ? null : code,
        errorMessage: code === 'USER_CANCELLED' ? null : rawMessage,
        diagnosticLogs: extraLogs,
      }));
      setScannerOpen(false);
      if (code !== 'USER_CANCELLED') {
        setActiveTab('setup');
      }
    } finally {
      setConnectingDeviceId(null);
    }
  };

  // Connect or Disconnect Bluetooth (opens in-app scanner modal on Android & Web)
  const handleConnectBluetooth = async () => {
    if (bleState.status === 'connected') {
      bleClientRef.current?.disconnect();
      setBleState((prev) => ({
        ...prev,
        status: 'disconnected',
        deviceName: null,
        deviceId: null,
        activeServiceUuid: null,
        activeCharUuid: null,
        discovered: [],
        errorCode: null,
        errorMessage: null,
      }));
      return;
    }

    if (isNativeBluetoothPlatform()) {
      setScannerOpen(true);
      return;
    }

    setScannerOpen(true);
  };

  const handleRetryBluetooth = async () => {
    if (!bleClientRef.current?.hasLastDevice()) {
      await handleConnectBluetooth();
      return;
    }

    setBleState((prev) => ({
      ...prev,
      status: 'connecting',
      errorCode: null,
      errorMessage: null,
      diagnosticLogs: [...prev.diagnosticLogs, 'Retrying direct GATT reconnect...'],
    }));

    try {
      const snapshot = await bleClientRef.current.reconnectLastDevice(() => {
        setBleState((prev) => ({
          ...prev,
          status: 'disconnected',
          activeServiceUuid: null,
          activeCharUuid: null,
        }));
      });
      setBleState(snapshot);
      if (snapshot.detectedProtocol !== 'custom') {
        setState((prev) => ({ ...prev, protocol: snapshot.detectedProtocol }));
      }
    } catch (err: unknown) {
      const { code, rawMessage } = classifyBluetoothError(err);
      const extraLogs =
        typeof err === 'object' && err !== null && 'logs' in err && Array.isArray((err as { logs?: unknown }).logs)
          ? ((err as { logs: string[] }).logs)
          : [`Retry error (${code}): ${rawMessage}`];

      setBleState((prev) => ({
        ...prev,
        status: 'disconnected',
        errorCode: code === 'USER_CANCELLED' ? null : code,
        errorMessage: code === 'USER_CANCELLED' ? null : rawMessage,
        diagnosticLogs: extraLogs,
      }));
    }
  };

  const handleAutoTestProtocols = async () => {
    setAutoTesting(true);
    const protocolsToTry: BleProtocolId[] = [
      'elk_bledom',
      'happy_lighting',
      'jieli_ilink',
      'magic_led',
    ];
    const testColors: RgbColor[] = [
      { r: 255, g: 30, b: 30 },
      { r: 30, g: 220, b: 90 },
      { r: 40, g: 130, b: 255 },
      { r: 255, g: 140, b: 40 },
    ];

    try {
      for (let i = 0; i < protocolsToTry.length; i++) {
        const proto = protocolsToTry[i];
        const rgb = testColors[i];
        setState((prev) => ({ ...prev, isOn: true, activeScene: 'solid', protocol: proto, color: rgb }));
        dispatchPacket(encodePowerPacket(proto, true));
        dispatchPacket(encodeColorPacket(proto, rgb));
        await new Promise((r) => window.setTimeout(r, 450));
      }
    } finally {
      setAutoTesting(false);
    }
  };

  // Light control handlers
  const handleTogglePower = () => {
    const nextOn = !state.isOn;
    if (!nextOn) setMusicMode('off');
    setState((prev) => ({ ...prev, isOn: nextOn }));
    dispatchPacket(encodePowerPacket(state.protocol, nextOn));
  };

  const handleColorChange = (nextColor: RgbColor) => {
    setMusicMode('off');
    setState((prev) => ({
      ...prev,
      isOn: true,
      activeScene: 'solid',
      color: nextColor,
    }));
    dispatchPacket(encodeColorPacket(state.protocol, nextColor));
  };

  const handleBrightnessChange = (nextBrightness: number) => {
    setState((prev) => ({ ...prev, brightness: nextBrightness }));
    dispatchPacket(encodeBrightnessPacket(state.protocol, nextBrightness, state.color));
  };

  const handleSelectScene = (scene: LightingScene) => {
    setMusicMode('off');
    const nextSpeed = scene.defaultSpeed;
    setState((prev) => ({
      ...prev,
      isOn: true,
      activeScene: scene.id,
      effectSpeed: nextSpeed,
    }));
    dispatchPacket(encodeScenePacket(state.protocol, scene, nextSpeed));
  };

  const handleSpeedChange = (nextSpeed: number) => {
    setState((prev) => ({ ...prev, effectSpeed: nextSpeed }));
    dispatchPacket(encodeSpeedPacket(state.protocol, nextSpeed));
  };

  const handleAudioFrame = useCallback(
    (level: number, nextColor: RgbColor) => {
      setMusicLevel(level);
      setMusicColor(nextColor);
      const now = performance.now();
      if (now - lastMusicBleSendRef.current >= 160) {
        lastMusicBleSendRef.current = now;
        dispatchPacket(encodeColorPacket(state.protocol, nextColor));
      }
    },
    [dispatchPacket, state.protocol]
  );

  const handleSyncClock = () => {
    const now = new Date();
    dispatchPacket(encodeTimeSyncPacket(state.protocol, now));
    setLastClockSync(
      now.toLocaleTimeString(state.lang === 'bn' ? 'bn-BD' : 'en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    );
  };

  const handleSavePreset = (hex: string) => {
    const upper = hex.toUpperCase();
    setState((prev) => {
      if (prev.presets.some((p) => p.hex.toUpperCase() === upper)) {
        return prev;
      }
      const next: ColorPreset = {
        id: `custom-${Date.now()}`,
        nameBn: upper,
        nameEn: upper,
        hex: upper,
        custom: true,
      };
      return { ...prev, presets: [...prev.presets, next] };
    });
  };

  const handleDeletePreset = (id: string) => {
    setState((prev) => ({
      ...prev,
      presets: prev.presets.filter((p) => p.id !== id),
    }));
  };

  const handleAddAlarm = (alarm: Omit<LampAlarm, 'id' | 'enabled'>) => {
    setState((prev) => ({
      ...prev,
      alarms: [
        ...prev.alarms,
        {
          ...alarm,
          id: `alarm-${Date.now()}`,
          enabled: true,
        },
      ],
    }));
  };

  const handleToggleAlarm = (id: string) => {
    setState((prev) => ({
      ...prev,
      alarms: prev.alarms.map((a) =>
        a.id === id ? { ...a, enabled: !a.enabled } : a
      ),
    }));
  };

  const handleDeleteAlarm = (id: string) => {
    setState((prev) => ({
      ...prev,
      alarms: prev.alarms.filter((a) => a.id !== id),
    }));
  };

  const navItems: { id: ActiveTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'light', label: t.navLight, icon: Sun },
    { id: 'scenes', label: t.navScenes, icon: Sparkles },
    { id: 'music', label: t.navMusic, icon: AudioLines },
    { id: 'schedule', label: t.navSchedule, icon: AlarmClock },
    { id: 'setup', label: t.navSetup, icon: Sliders },
  ];

  const activeProtocolMeta = BLE_PROTOCOLS[state.protocol];

  return (
    <div className="min-h-dvh flex flex-col bg-[#0E1014] text-[#F4F5F7]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-[#0E1014]/90 backdrop-blur-md border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('light');
            }}
            className="font-display text-lg font-bold tracking-tight text-[#F4F5F7] whitespace-nowrap shrink-0"
          >
            {t.brand}
          </a>

          {/* Zone 2: 5 concise single-line navigation links (Desktop) */}
          <nav
            aria-label="Primary controls"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isCurrent = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isCurrent
                      ? 'border-amber-400 text-[#F4F5F7]'
                      : 'border-transparent text-[#9CA3B2] hover:text-[#F4F5F7]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleConnectBluetooth}
              disabled={bleState.status === 'connecting'}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                bleState.status === 'connected'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/25'
                  : 'bg-[#F4F5F7] text-[#0E1014] hover:bg-white'
              }`}
            >
              {bleState.status === 'connected' ? (
                <BluetoothConnected className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Bluetooth className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="max-w-[140px] truncate">
                {bleState.status === 'connecting'
                  ? t.connecting
                  : bleState.status === 'connected'
                    ? bleState.deviceName ?? t.connected
                    : t.connectBluetooth}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main id="top" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:py-8">
        {/* Compact Workspace Utility Bar (Title + Language switch) */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <h1 className="text-base sm:text-lg font-semibold tracking-tight text-[#F4F5F7]">
            {t.workspaceTitle}
          </h1>

          <div
            role="group"
            aria-label="Language switcher"
            className="inline-flex p-0.5 rounded-lg bg-[#14171F] border border-white/[0.08]"
          >
            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, lang: 'bn' }))}
              aria-pressed={state.lang === 'bn'}
              className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                state.lang === 'bn'
                  ? 'bg-[#232732] text-[#F4F5F7]'
                  : 'text-[#9CA3B2] hover:text-[#F4F5F7]'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, lang: 'en' }))}
              aria-pressed={state.lang === 'en'}
              className={`min-h-[34px] px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                state.lang === 'en'
                  ? 'bg-[#232732] text-[#F4F5F7]'
                  : 'text-[#9CA3B2] hover:text-[#F4F5F7]'
              }`}
            >
              EN
            </button>
          </div>
        </div>

        {(bleState.errorCode || bleState.errorMessage) && (
          <div
            role="alert"
            className="mb-5 rounded-xl px-4 py-3 bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-3"
          >
            <span className="leading-relaxed">
              {bleState.errorCode === 'GATT_CONNECT_FAILED'
                ? t.errGattFailed
                : bleState.errorCode === 'NO_MATCHING_SERVICES'
                  ? t.errNoMatchingServices
                  : bleState.errorCode === 'NO_WRITABLE_CHAR'
                    ? t.errNoWritableChar
                    : bleState.errorCode === 'SECURITY_BLOCKED'
                      ? t.errSecurityBlocked
                      : `${t.bleErrorPrefix}: ${bleState.errorMessage}`}
            </span>
            <div className="flex items-center gap-3 shrink-0">
              {bleState.canQuickReconnect && (
                <button
                  type="button"
                  onClick={handleRetryBluetooth}
                  className="px-3 py-1.5 rounded-lg bg-amber-400 text-[#0E1014] font-semibold cursor-pointer whitespace-nowrap"
                >
                  {t.retryDirect}
                </button>
              )}
              {activeTab !== 'setup' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('setup')}
                  className="underline font-medium text-amber-300 cursor-pointer"
                >
                  {t.openSetupHint}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setBleState((prev) => ({
                    ...prev,
                    errorCode: null,
                    errorMessage: null,
                  }))
                }
                className="underline cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        )}

        {/* Balanced 2-Column Hardware Studio Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Focal Anchor: Live G-Lamp Hardware Twin */}
          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <GLampTwin
                lang={state.lang}
                isOn={state.isOn}
                color={state.color}
                brightness={state.brightness}
                activeScene={state.activeScene}
                effectSpeed={state.effectSpeed}
                musicActive={musicMode !== 'off'}
                musicLevel={musicLevel}
                musicColor={musicColor}
                clock24h={state.clock24h}
                hasActiveAlarm={state.alarms.some((a) => a.enabled)}
                deviceName={bleState.deviceName}
              activeProtocolLabel={activeProtocolMeta.name}
              onTogglePower={handleTogglePower}
            />
          </div>

          {/* Right Control Deck */}
          <section
            aria-label={navItems.find((i) => i.id === activeTab)?.label}
            className="lg:col-span-7 rounded-2xl bg-[#14171F] border border-white/[0.08] p-5 sm:p-7"
          >
            {activeTab === 'light' && (
              <LightControlPanel
                lang={state.lang}
                isOn={state.isOn}
                color={state.color}
                brightness={state.brightness}
                kelvin={state.kelvin}
                colorMode={state.colorMode}
                presets={state.presets}
                onColorChange={handleColorChange}
                onBrightnessChange={handleBrightnessChange}
                onKelvinChange={(kelvin) => setState((prev) => ({ ...prev, kelvin }))}
                onColorModeChange={(colorMode) =>
                  setState((prev) => ({ ...prev, colorMode }))
                }
                onSavePreset={handleSavePreset}
                onDeletePreset={handleDeletePreset}
              />
            )}

            {activeTab === 'scenes' && (
              <ScenesPanel
                lang={state.lang}
                isOn={state.isOn}
                activeScene={state.activeScene}
                effectSpeed={state.effectSpeed}
                onSelectScene={handleSelectScene}
                onClearScene={() => {
                  setState((prev) => ({ ...prev, activeScene: 'solid' }));
                  dispatchPacket(encodeColorPacket(state.protocol, state.color));
                }}
                onSpeedChange={handleSpeedChange}
              />
            )}

            {activeTab === 'music' && (
              <MusicSyncPanel
                lang={state.lang}
                musicMode={musicMode}
                sensitivity={musicSensitivity}
                palette={musicPalette}
                onModeChange={(nextMode) => {
                  if (nextMode !== 'off' && !state.isOn) {
                    setState((prev) => ({ ...prev, isOn: true }));
                    dispatchPacket(encodePowerPacket(state.protocol, true));
                  }
                  setMusicMode(nextMode);
                }}
                onSensitivityChange={setMusicSensitivity}
                onPaletteChange={setMusicPalette}
                onAudioFrame={handleAudioFrame}
              />
            )}

            {activeTab === 'schedule' && (
              <SchedulePanel
                lang={state.lang}
                clock24h={state.clock24h}
                lastClockSync={lastClockSync}
                sleepSecondsLeft={sleepSecondsLeft}
                alarms={state.alarms}
                onToggleClockFormat={(clock24h) =>
                  setState((prev) => ({ ...prev, clock24h }))
                }
                onSyncClock={handleSyncClock}
                onStartSleepTimer={(mins) => setSleepSecondsLeft(mins * 60)}
                onCancelSleepTimer={() => setSleepSecondsLeft(null)}
                onAddAlarm={handleAddAlarm}
                onToggleAlarm={handleToggleAlarm}
                onDeleteAlarm={handleDeleteAlarm}
              />
            )}

            {activeTab === 'setup' && (
              <BluetoothSetupPanel
                lang={state.lang}
                protocol={state.protocol}
                customServiceUuid={state.customServiceUuid}
                bleState={bleState}
                lastPacketHex={lastPacketHex}
                autoTesting={autoTesting}
                onProtocolChange={(protocol) => {
                  setState((prev) => ({ ...prev, protocol }));
                  setLastPacketHex(
                    formatBytesHex(encodeColorPacket(protocol, state.color))
                  );
                }}
                onCustomServiceChange={(customServiceUuid) =>
                  setState((prev) => ({ ...prev, customServiceUuid }))
                }
                onSelectCharacteristic={(serviceUuid, charUuid) => {
                  const ok = bleClientRef.current?.selectCharacteristic(
                    serviceUuid,
                    charUuid
                  );
                  if (ok) {
                    setBleState((prev) => ({
                      ...prev,
                      activeServiceUuid: serviceUuid,
                      activeCharUuid: charUuid,
                      errorCode: null,
                      errorMessage: null,
                    }));
                  }
                }}
                onQuickTestColor={handleColorChange}
                onAutoTestProtocols={handleAutoTestProtocols}
                onSendRawHex={dispatchPacket}
                onConnectClick={handleConnectBluetooth}
              />
            )}
          </section>
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (56px height; combined with 56px header = 112px <= 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#0E1014]/95 backdrop-blur-md border-t border-white/[0.08] grid grid-cols-5"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const isCurrent = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={isCurrent ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                isCurrent ? 'text-amber-400' : 'text-[#9CA3B2]'
              }`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="text-[10px] font-medium whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
      {/* In-App Native Android & Web Bluetooth Device Scanner Modal */}
      <BluetoothScannerModal
        open={scannerOpen}
        lang={state.lang}
        bleSupported={bleState.supported}
        bleClient={bleClientRef.current}
        connectingDeviceId={connectingDeviceId}
        onClose={() => {
          if (!connectingDeviceId) setScannerOpen(false);
        }}
        onSelectNativeDevice={handleSelectNativeDevice}
        onOpenWebPicker={startWebBluetoothConnect}
      />
    </div>
  );
}
