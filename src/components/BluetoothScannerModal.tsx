import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  BluetoothSearching,
  Loader2,
  MapPin,
  RefreshCw,
  Settings,
  ShieldAlert,
  Signal,
  X,
} from 'lucide-react';
import {
  getSignalStrengthBars,
  isLikelyLampDevice,
  mergeAndSortScannedDevices,
  ScannedBleDevice,
} from '../utils/bleScanUtils';
import { COPY, Language } from '../utils/i18n';
import {
  isNativeBluetoothPlatform,
  LampBluetoothClient,
  NativeBleEnvironmentStatus,
} from '../utils/webBluetooth';

interface BluetoothScannerModalProps {
  open: boolean;
  lang: Language;
  bleSupported: boolean;
  bleClient: LampBluetoothClient;
  connectingDeviceId: string | null;
  onClose: () => void;
  onSelectNativeDevice: (device: ScannedBleDevice) => void;
  onOpenWebPicker: () => void;
}

export const BluetoothScannerModal: React.FC<BluetoothScannerModalProps> = ({
  open,
  lang,
  bleSupported,
  bleClient,
  connectingDeviceId,
  onClose,
  onSelectNativeDevice,
  onOpenWebPicker,
}) => {
  const t = COPY[lang];
  const isNative = isNativeBluetoothPlatform();

  const [envStatus, setEnvStatus] = useState<NativeBleEnvironmentStatus>({
    permissionGranted: true,
    bluetoothEnabled: true,
    locationEnabled: true,
    errorMessage: null,
  });
  const [devices, setDevices] = useState<ScannedBleDevice[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [showUnnamed, setShowUnnamed] = useState(true);

  const scanTimerRef = useRef<number | null>(null);

  const stopScan = useCallback(async () => {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setScanning(false);
    if (isNative) {
      await bleClient.stopNativeScan();
    }
  }, [bleClient, isNative]);

  const startNativeDiscovery = useCallback(async () => {
    if (!isNative) return;
    await stopScan();
    setScanError(null);

    const status = await bleClient.getNativeEnvironmentStatus();
    setEnvStatus(status);
    if (!status.permissionGranted) {
      return;
    }

    if (!status.bluetoothEnabled) {
      try {
        await bleClient.requestEnableNativeBluetooth();
        const refreshed = await bleClient.getNativeEnvironmentStatus();
        setEnvStatus(refreshed);
        if (!refreshed.bluetoothEnabled) return;
      } catch {
        return;
      }
    }

    // Load already-paired & currently-connected Android Bluetooth devices immediately
    const known = await bleClient.getNativeKnownDevices();
    setDevices(known);

    // Start active BLE scan for all nearby devices
    try {
      setScanning(true);
      await bleClient.startNativeScan((found) => {
        setDevices((prev) => mergeAndSortScannedDevices(prev, found));
      });

      scanTimerRef.current = window.setTimeout(() => {
        stopScan();
      }, 15000);
    } catch (err: unknown) {
      setScanning(false);
      setScanError(err instanceof Error ? err.message : String(err ?? 'Scan error'));
    }
  }, [bleClient, isNative, stopScan]);

  // Auto-start scan whenever modal opens on native Android
  useEffect(() => {
    if (!open) {
      stopScan();
      return;
    }
    if (isNative) {
      startNativeDiscovery();
    }
    return () => {
      stopScan();
    };
  }, [open, isNative, startNativeDiscovery, stopScan]);

  // Re-check permissions, Bluetooth, and Location automatically when returning from Android Settings
  useEffect(() => {
    if (!open || !isNative) return;
    const handleResume = () => {
      if (document.visibilityState === 'visible' && !connectingDeviceId) {
        startNativeDiscovery();
      }
    };
    document.addEventListener('visibilitychange', handleResume);
    return () => document.removeEventListener('visibilitychange', handleResume);
  }, [open, isNative, connectingDeviceId, startNativeDiscovery]);

  // Escape key closes modal cleanly
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const visibleDevices = showUnnamed
    ? devices
    : devices.filter((d) => Boolean(d.name));

  const nearbyDevices = visibleDevices.filter((d) => d.source === 'scan');
  const pairedDevices = visibleDevices.filter(
    (d) => d.source === 'bonded' || d.source === 'connected'
  );

  const renderDeviceRow = (dev: ScannedBleDevice) => {
    const isLamp = isLikelyLampDevice(dev.name);
    const bars = getSignalStrengthBars(dev.rssi);
    const isConnectingThis = connectingDeviceId === dev.deviceId;

    return (
      <li key={dev.deviceId}>
        <button
          type="button"
          disabled={Boolean(connectingDeviceId)}
          onClick={async () => {
            await stopScan();
            onSelectNativeDevice(dev);
          }}
          className={`w-full min-h-[56px] p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-60 ${
            isLamp
              ? 'bg-[#1D2230] border-amber-400/50 hover:border-amber-400'
              : 'bg-[#10131A] border-white/[0.08] hover:border-white/25'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#F4F5F7] truncate">
                {dev.name ?? t.scannerUnnamed}
              </span>
              {isLamp && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 border border-amber-400/35 shrink-0">
                  {t.scannerLikelyLamp}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2.5 mt-1 text-[11px] font-mono text-[#9CA3B2]">
              <span className="truncate">{dev.deviceId}</span>
              {typeof dev.rssi === 'number' && (
                <span className="inline-flex items-center gap-1 shrink-0 text-[#CBD5E1]">
                  <Signal className="w-3 h-3" aria-hidden="true" />
                  {dev.rssi} dBm ({bars}/4)
                </span>
              )}
            </div>
          </div>

          <span className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#F4F5F7] text-[#0E1014] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0">
            {isConnectingThis ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                <span>{t.scannerConnectingTo}</span>
              </>
            ) : (
              <span>{t.scannerConnectTap}</span>
            )}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ble-scanner-title"
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-[#14171F] border border-white/[0.12] text-[#F4F5F7] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="ble-scanner-title"
              className="text-base font-semibold text-[#F4F5F7] flex items-center gap-2"
            >
              <BluetoothSearching className="w-5 h-5 text-amber-400 shrink-0" aria-hidden="true" />
              <span>{t.scannerTitle}</span>
            </h2>
            <p className="text-xs text-[#9CA3B2] mt-1 leading-relaxed">
              {t.scannerSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.scannerClose}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#1D2230] hover:bg-[#272E40] flex items-center justify-center text-[#CBD5E1] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!isNative ? (
            <div className="space-y-4">
              <p className="text-xs text-[#D1D5DB] leading-relaxed">
                {bleSupported ? t.scannerWebHint : t.browserUnsupported}
              </p>
              {bleSupported && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenWebPicker();
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0E1014] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Bluetooth className="w-4 h-4" aria-hidden="true" />
                  <span>{t.scannerWebPickerBtn}</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Permission Denied Alert */}
              {!envStatus.permissionGranted && (
                <div
                  role="alert"
                  className="rounded-xl p-3.5 bg-rose-500/10 border border-rose-500/35 space-y-2.5"
                >
                  <div className="flex items-start gap-2 text-xs text-rose-200 leading-relaxed">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{t.scannerPermErr}</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => bleClient.openNativeAppSettings()}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-400 text-[#0E1014] text-xs font-semibold cursor-pointer"
                    >
                      {t.scannerOpenPerms}
                    </button>
                    <button
                      type="button"
                      onClick={startNativeDiscovery}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#232732] text-[#F4F5F7] text-xs font-medium cursor-pointer"
                    >
                      {t.retryDirect}
                    </button>
                  </div>
                </div>
              )}

              {/* Bluetooth Disabled Alert */}
              {envStatus.permissionGranted && !envStatus.bluetoothEnabled && (
                <div
                  role="alert"
                  className="rounded-xl p-3.5 bg-amber-500/10 border border-amber-400/35 space-y-2.5"
                >
                  <div className="flex items-start gap-2 text-xs text-amber-200 leading-relaxed">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{t.scannerBtOff}</span>
                  </div>
                  <button
                    type="button"
                    onClick={startNativeDiscovery}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-400 text-[#0E1014] text-xs font-semibold cursor-pointer"
                  >
                    {t.scannerTurnOnBt}
                  </button>
                </div>
              )}

              {/* Location Off Helper (Critical for Android <= 11 and some ColorOS/MIUI phones) */}
              {envStatus.permissionGranted && !envStatus.locationEnabled && (
                <div className="rounded-xl p-3.5 bg-[#1B202C] border border-amber-400/30 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-start gap-2 text-xs text-amber-200 leading-relaxed flex-1 min-w-[200px]">
                    <MapPin className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{t.scannerLocOff}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => bleClient.openNativeLocationSettings()}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-xs font-semibold cursor-pointer shrink-0"
                  >
                    {t.scannerOpenLoc}
                  </button>
                </div>
              )}

              {scanError && (
                <div
                  role="alert"
                  className="rounded-xl px-3.5 py-2.5 bg-rose-500/10 border border-rose-500/30 text-xs text-rose-200"
                >
                  {scanError}
                </div>
              )}

              {/* Filter & Scanning Status Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9CA3B2]">
                <div className="flex items-center gap-2">
                  {scanning ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 text-amber-400 animate-spin" aria-hidden="true" />
                      <span className="text-amber-300 font-medium">{t.scannerScanning}</span>
                    </>
                  ) : (
                    <span>{visibleDevices.length} found</span>
                  )}
                </div>

                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showUnnamed}
                    onChange={(e) => setShowUnnamed(e.target.checked)}
                    className="accent-amber-400 w-4 h-4"
                  />
                  <span>{t.scannerShowUnnamed}</span>
                </label>
              </div>

              {/* Nearby Live BLE Scan Results */}
              {nearbyDevices.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3B2]">
                    {t.scannerNearbySection} ({nearbyDevices.length})
                  </h3>
                  <ul className="space-y-2">{nearbyDevices.map(renderDeviceRow)}</ul>
                </div>
              )}

              {/* Paired on Phone Devices (Always visible immediately!) */}
              {pairedDevices.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9CA3B2]">
                    {t.scannerPairedSection} ({pairedDevices.length})
                  </h3>
                  <p className="text-[11px] text-[#9CA3B2] leading-relaxed">
                    {t.scannerPairedHint}
                  </p>
                  <ul className="space-y-2">{pairedDevices.map(renderDeviceRow)}</ul>
                </div>
              )}

              {/* Empty State */}
              {visibleDevices.length === 0 && !scanning && envStatus.permissionGranted && envStatus.bluetoothEnabled && (
                <div className="rounded-xl bg-[#10131A] border border-white/[0.08] p-5 text-center space-y-2">
                  <div className="text-sm font-medium text-[#E5E7EB]">
                    {t.scannerEmptyTitle}
                  </div>
                  <p className="text-xs text-[#9CA3B2] leading-relaxed">
                    {t.scannerEmptyHint}
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Controls */}
        {isNative && (
          <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#10131A] flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => bleClient.openNativeBluetoothSettings()}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#1D2230] hover:bg-[#272E40] text-xs font-medium text-[#D1D5DB] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.scannerOpenBtSettings}</span>
            </button>

            <button
              type="button"
              onClick={scanning ? stopScan : startNativeDiscovery}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0E1014] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{scanning ? t.scannerStopBtn : t.scannerScanBtn}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
