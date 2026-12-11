import React, { useState } from 'react';
import { Bluetooth, Send, Terminal, Wand2 } from 'lucide-react';
import {
  BLE_PROTOCOLS,
  BleProtocolId,
  parseHexCommand,
} from '../utils/bleProtocols';
import {
  BleConnectionSnapshot,
  isNativeBluetoothPlatform,
} from '../utils/webBluetooth';
import { COPY, Language } from '../utils/i18n';
import { RgbColor } from '../utils/colorMath';

interface BluetoothSetupPanelProps {
  lang: Language;
  protocol: BleProtocolId;
  customServiceUuid: string;
  bleState: BleConnectionSnapshot;
  lastPacketHex: string | null;
  autoTesting: boolean;
  onProtocolChange: (protocol: BleProtocolId) => void;
  onCustomServiceChange: (uuid: string) => void;
  onSelectCharacteristic: (serviceUuid: string, charUuid: string) => void;
  onQuickTestColor: (rgb: RgbColor) => void;
  onAutoTestProtocols: () => void;
  onSendRawHex: (bytes: Uint8Array) => void;
  onConnectClick: () => void;
}

export const BluetoothSetupPanel: React.FC<BluetoothSetupPanelProps> = ({
  lang,
  protocol,
  customServiceUuid,
  bleState,
  lastPacketHex,
  autoTesting,
  onProtocolChange,
  onCustomServiceChange,
  onSelectCharacteristic,
  onQuickTestColor,
  onAutoTestProtocols,
  onSendRawHex,
  onConnectClick,
}) => {
  const t = COPY[lang];
  const [hexInput, setHexInput] = useState('7E 00 04 F0 00 01 FF 00 EF');
  const [hexError, setHexError] = useState<string | null>(null);

  const handleSendHex = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseHexCommand(hexInput);
    if (!parsed) {
      setHexError(t.invalidHex);
      return;
    }
    setHexError(null);
    onSendRawHex(parsed);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#F4F5F7]">{t.setupTitle}</h2>
        <p className="text-sm text-[#9CA3B2] mt-1">{t.setupDesc}</p>
      </div>

      {/* Browser Web Bluetooth Capability Notice */}
      <div
        className={`rounded-xl px-4 py-3.5 border text-xs leading-relaxed ${
          bleState.supported
            ? 'bg-[#10131A] border-white/[0.08] text-[#D1D5DB]'
            : 'bg-amber-500/10 border-amber-400/35 text-amber-200'
        }`}
      >
        {bleState.supported
          ? isNativeBluetoothPlatform()
            ? t.nativeAndroidSupported
            : t.browserSupported
          : t.browserUnsupported}
      </div>

      {/* Mobile Connection Troubleshooting Guide (Classic Audio vs BLE Light) */}
      <div className="rounded-xl bg-[#10131A] border border-white/[0.08] p-4 space-y-2">
        <h3 className="text-sm font-semibold text-amber-300">
          {t.whyNotConnectTitle}
        </h3>
        <ul className="space-y-1.5 text-xs text-[#D1D5DB] leading-relaxed">
          <li>{t.whyNotConnect1}</li>
          <li>{t.whyNotConnect2}</li>
          <li>{t.whyNotConnect3}</li>
          <li>{t.whyNotConnect4}</li>
        </ul>
      </div>

      {/* Live Connection Diagnostic Log */}
      {bleState.diagnosticLogs.length > 0 && (
        <div className="rounded-xl bg-[#0B0D12] border border-white/[0.08] p-4 space-y-2">
          <div className="text-xs font-semibold text-[#E5E7EB]">
            {t.diagnosticLogTitle}
          </div>
          <ol className="space-y-1 font-mono text-[11px] text-[#9CA3B2] leading-relaxed">
            {bleState.diagnosticLogs.map((line, i) => (
              <li key={i} className="break-all">
                {i + 1}. {line}
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* BLE Chipset Protocol Selector */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium text-[#E5E7EB]">{t.protocolLabel}</div>
          <button
            type="button"
            disabled={autoTesting}
            onClick={onAutoTestProtocols}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-xs font-medium text-amber-200 flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Wand2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{autoTesting ? t.autoTesting : t.autoTestBtn}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(Object.keys(BLE_PROTOCOLS) as BleProtocolId[]).map((id) => {
            const prof = BLE_PROTOCOLS[id];
            const selected = protocol === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={selected}
                onClick={() => onProtocolChange(id)}
                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  selected
                    ? 'bg-[#202430] border-amber-400/75'
                    : 'bg-[#10131A] border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div className="text-sm font-semibold text-[#F4F5F7]">{prof.name}</div>
                <div className="text-[11px] font-mono text-amber-300/90 mt-0.5">
                  {prof.chipsets}
                </div>
                <p className="text-xs text-[#9CA3B2] mt-1.5 leading-relaxed">
                  {lang === 'bn' ? prof.descriptionBn : prof.descriptionEn}
                </p>
              </button>
            );
          })}
        </div>

        {protocol === 'custom' && (
          <div className="pt-2">
            <label
              htmlFor="custom-service-uuid"
              className="block text-xs text-[#9CA3B2] mb-1.5"
            >
              {t.serviceUuid}
            </label>
            <input
              id="custom-service-uuid"
              type="text"
              value={customServiceUuid}
              onChange={(e) => onCustomServiceChange(e.target.value)}
              placeholder="0000ae01-0000-1000-8000-00805f9b34fb"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#10131A] border border-white/[0.1] font-mono text-xs text-[#F4F5F7] focus:outline-none focus:border-amber-400"
            />
          </div>
        )}
      </div>

      {/* Hardware Test Flashes & Last Encoded Packet */}
      <div className="pt-5 border-t border-white/[0.08] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-[#E5E7EB]">{t.testControls}</h3>
          {lastPacketHex && (
            <div className="text-xs text-[#9CA3B2] font-mono tabular-nums">
              {t.lastPacket}:{' '}
              <span data-testid="last-packet-hex" className="text-amber-300">
                {lastPacketHex}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onQuickTestColor({ r: 255, g: 40, b: 40 })}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#10131A] hover:bg-[#1B202C] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] cursor-pointer"
          >
            {t.testRed}
          </button>
          <button
            type="button"
            onClick={() => onQuickTestColor({ r: 40, g: 220, b: 100 })}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#10131A] hover:bg-[#1B202C] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] cursor-pointer"
          >
            {t.testGreen}
          </button>
          <button
            type="button"
            onClick={() => onQuickTestColor({ r: 40, g: 140, b: 255 })}
            className="min-h-[44px] px-3 py-2 rounded-xl bg-[#10131A] hover:bg-[#1B202C] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] cursor-pointer"
          >
            {t.testBlue}
          </button>
        </div>

        {/* Raw Hex Command Input */}
        <form onSubmit={handleSendHex} className="space-y-2 pt-2" noValidate>
          <label
            htmlFor="raw-hex-input"
            className="flex items-center gap-1.5 text-xs text-[#9CA3B2]"
          >
            <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.customHexLabel}</span>
          </label>
          <div className="flex gap-2">
            <input
              id="raw-hex-input"
              type="text"
              value={hexInput}
              onChange={(e) => setHexInput(e.target.value)}
              placeholder={t.customHexPlaceholder}
              className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl bg-[#10131A] border border-white/[0.1] font-mono text-xs text-[#F4F5F7] focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#232732] hover:bg-[#2F3545] text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.sendHex}</span>
            </button>
          </div>
          {hexError && (
            <p role="alert" className="text-xs text-rose-300">
              {hexError}
            </p>
          )}
        </form>
      </div>

      {/* Discovered GATT Services Inspector */}
      <div className="pt-5 border-t border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-medium text-[#E5E7EB]">{t.discoveredServices}</h3>
          {bleState.status !== 'connected' && bleState.supported && (
            <button
              type="button"
              onClick={onConnectClick}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#232732] hover:bg-[#2E3444] text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 cursor-pointer"
            >
              <Bluetooth className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.connectBluetooth}</span>
            </button>
          )}
        </div>

        {bleState.discovered.length === 0 ? (
          <p className="text-xs text-[#9CA3B2] leading-relaxed">{t.noDeviceConnected}</p>
        ) : (
          <ul className="space-y-2">
            {bleState.discovered.map((item) => {
              const writable = item.canWrite || item.canWriteWithoutResponse;
              const isActive =
                bleState.activeServiceUuid?.toLowerCase() === item.serviceUuid.toLowerCase() &&
                bleState.activeCharUuid?.toLowerCase() === item.characteristicUuid.toLowerCase();
              return (
                <li
                  key={`${item.serviceUuid}-${item.characteristicUuid}`}
                  className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                    isActive
                      ? 'bg-[#202430] border-amber-400/60'
                      : 'bg-[#10131A] border-white/[0.07]'
                  }`}
                >
                  <div className="font-mono min-w-0">
                    <div className="text-[#E5E7EB] truncate">S: {item.serviceUuid}</div>
                    <div className="text-[#9CA3B2] truncate">C: {item.characteristicUuid}</div>
                  </div>
                  {writable && (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectCharacteristic(item.serviceUuid, item.characteristicUuid)
                      }
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium shrink-0 cursor-pointer ${
                        isActive
                          ? 'bg-amber-400 text-[#0E1014]'
                          : 'bg-[#232732] text-[#F4F5F7] hover:bg-[#303647]'
                      }`}
                    >
                      {isActive ? t.connected : 'Use'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Clear Step-by-Step Pairing Guide */}
      <div className="pt-5 border-t border-white/[0.08] space-y-2">
        <h3 className="text-sm font-medium text-[#E5E7EB]">{t.pairingGuideTitle}</h3>
        <ol className="space-y-1.5 text-xs text-[#9CA3B2] leading-relaxed">
          <li>{t.pairingStep1}</li>
          <li>{t.pairingStep2}</li>
          <li>{t.pairingStep3}</li>
        </ol>
      </div>
    </div>
  );
};
