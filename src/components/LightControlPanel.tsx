import React, { useState } from 'react';
import { Plus, Sun, Trash2 } from 'lucide-react';
import { ColorWheel } from './ColorWheel';
import { hexToRgb, kelvinToRgb, RgbColor, rgbToHex } from '../utils/colorMath';
import { COPY, Language } from '../utils/i18n';

export interface ColorPreset {
  id: string;
  nameBn: string;
  nameEn: string;
  hex: string;
  custom?: boolean;
}

export const DEFAULT_COLOR_PRESETS: ColorPreset[] = [
  { id: 'warm-amber', nameBn: 'উষ্ণ অ্যাম্বার', nameEn: 'Warm Amber', hex: '#FF8A3D' },
  { id: 'soft-coral', nameBn: 'কোরাল সূর্যাস্ত', nameEn: 'Coral Sunset', hex: '#FF5E62' },
  { id: 'bedside-gold', nameBn: 'নাইট গোল্ড', nameEn: 'Bedside Gold', hex: '#FFD07B' },
  { id: 'mint-calm', nameBn: 'শান্ত মিন্ট', nameEn: 'Calm Mint', hex: '#34D399' },
  { id: 'sky-blue', nameBn: 'আকাশী নীল', nameEn: 'Sky Blue', hex: '#38BDF8' },
  { id: 'deep-indigo', nameBn: 'রাতের নীল', nameEn: 'Night Indigo', hex: '#6366F1' },
  { id: 'rose-bloom', nameBn: 'গোলাপি আভা', nameEn: 'Rose Bloom', hex: '#F472B6' },
  { id: 'pure-daylight', nameBn: 'সাদা আলো', nameEn: 'Pure White', hex: '#FFF6E8' },
];

interface LightControlPanelProps {
  lang: Language;
  isOn: boolean;
  color: RgbColor;
  brightness: number;
  kelvin: number;
  colorMode: 'rgb' | 'white';
  presets: ColorPreset[];
  onColorChange: (color: RgbColor) => void;
  onBrightnessChange: (value: number) => void;
  onKelvinChange: (kelvin: number) => void;
  onColorModeChange: (mode: 'rgb' | 'white') => void;
  onSavePreset: (hex: string) => void;
  onDeletePreset: (id: string) => void;
}

export const LightControlPanel: React.FC<LightControlPanelProps> = ({
  lang,
  isOn,
  color,
  brightness,
  kelvin,
  colorMode,
  presets,
  onColorChange,
  onBrightnessChange,
  onKelvinChange,
  onColorModeChange,
  onSavePreset,
  onDeletePreset,
}) => {
  const t = COPY[lang];
  const [savedFeedback, setSavedFeedback] = useState(false);
  const currentHex = rgbToHex(color);

  const handleSave = () => {
    onSavePreset(currentHex);
    setSavedFeedback(true);
    window.setTimeout(() => setSavedFeedback(false), 1800);
  };

  const handleWhiteKelvin = (nextK: number) => {
    onKelvinChange(nextK);
    onColorChange(kelvinToRgb(nextK));
  };

  return (
    <div className="space-y-6">
      {/* Mode Switcher: RGB vs Color Temperature */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Color mode"
          className="inline-flex p-1 rounded-xl bg-[#10131A] border border-white/[0.08]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={colorMode === 'rgb'}
            onClick={() => onColorModeChange('rgb')}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              colorMode === 'rgb'
                ? 'bg-[#232732] text-[#F4F5F7]'
                : 'text-[#9CA3B2] hover:text-[#F4F5F7]'
            }`}
          >
            {t.colorModeRgb}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={colorMode === 'white'}
            onClick={() => {
              onColorModeChange('white');
              onColorChange(kelvinToRgb(kelvin));
            }}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              colorMode === 'white'
                ? 'bg-[#232732] text-[#F4F5F7]'
                : 'text-[#9CA3B2] hover:text-[#F4F5F7]'
            }`}
          >
            {t.colorModeWhite}
          </button>
        </div>

        <div className="flex items-center gap-3 font-mono text-xs text-[#9CA3B2] tabular-nums">
          <span>{currentHex}</span>
          <span aria-hidden="true">·</span>
          <span>
            R {color.r} / G {color.g} / B {color.b}
          </span>
        </div>
      </div>

      {/* Primary Picker Area */}
      {colorMode === 'rgb' ? (
        <div className="py-2 flex flex-col items-center gap-4">
          <ColorWheel
            color={color}
            disabled={!isOn}
            onChange={onColorChange}
            ariaLabel={t.colorModeRgb}
          />
        </div>
      ) : (
        <div className="py-4 space-y-5">
          <div className="flex items-center justify-between text-sm">
            <label htmlFor="kelvin-slider" className="font-medium text-[#E5E7EB]">
              {t.colorTemp}
            </label>
            <span className="font-mono tabular-nums text-amber-300 font-semibold">
              {kelvin}K
            </span>
          </div>

          <input
            id="kelvin-slider"
            type="range"
            min={2200}
            max={6500}
            step={100}
            value={kelvin}
            disabled={!isOn}
            onChange={(e) => handleWhiteKelvin(Number(e.target.value))}
            className="hardware-slider"
            style={{
              background:
                'linear-gradient(90deg, #FF9329 0%, #FFD6A0 50%, #F0F6FF 100%)',
            }}
          />

          <div className="grid grid-cols-3 gap-2">
            {[
              { label: t.warmWhite, k: 2700 },
              { label: t.neutralWhite, k: 4200 },
              { label: t.coolWhite, k: 6200 },
            ].map((item) => (
              <button
                key={item.k}
                type="button"
                disabled={!isOn}
                onClick={() => handleWhiteKelvin(item.k)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  Math.abs(kelvin - item.k) <= 300
                    ? 'bg-[#232732] border-amber-400/60 text-[#F4F5F7]'
                    : 'bg-[#10131A] border-white/[0.08] text-[#9CA3B2] hover:text-[#F4F5F7]'
                }`}
              >
                {item.label} · {item.k}K
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Brightness Control */}
      <div className="pt-5 border-t border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between">
          <label
            htmlFor="brightness-slider"
            className="flex items-center gap-2 text-sm font-medium text-[#E5E7EB]"
          >
            <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>{t.brightness}</span>
          </label>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#F4F5F7]">
            {brightness}%
          </span>
        </div>

        <input
          id="brightness-slider"
          type="range"
          min={1}
          max={100}
          value={brightness}
          disabled={!isOn}
          onChange={(e) => onBrightnessChange(Number(e.target.value))}
          className="hardware-slider"
          style={{
            background: `linear-gradient(90deg, ${currentHex} 0%, ${currentHex} ${brightness}%, #232732 ${brightness}%, #232732 100%)`,
          }}
        />

        <div className="grid grid-cols-4 gap-2 pt-1">
          {[25, 50, 75, 100].map((step) => (
            <button
              key={step}
              type="button"
              disabled={!isOn}
              onClick={() => onBrightnessChange(step)}
              className={`min-h-[40px] rounded-lg text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                brightness === step
                  ? 'bg-[#F4F5F7] text-[#0E1014] font-semibold'
                  : 'bg-[#10131A] text-[#9CA3B2] border border-white/[0.06] hover:text-[#F4F5F7]'
              }`}
            >
              {step}%
            </button>
          ))}
        </div>
      </div>

      {/* Saved Swatches & Custom Preset Action */}
      <div className="pt-5 border-t border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-[#F4F5F7]">{t.savedPresets}</h3>
          <button
            type="button"
            onClick={handleSave}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#232732] hover:bg-[#2C3240] text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{savedFeedback ? t.presetSavedToast : t.saveCurrentColor}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {presets.map((preset) => {
            const isSelected = currentHex === preset.hex.toUpperCase();
            const label = lang === 'bn' ? preset.nameBn : preset.nameEn;
            return (
              <div
                key={preset.id}
                className={`group relative flex items-center rounded-xl border transition-colors ${
                  isSelected
                    ? 'bg-[#232732] border-amber-400/70'
                    : 'bg-[#10131A] border-white/[0.07] hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    const rgb = hexToRgb(preset.hex);
                    if (rgb) {
                      onColorModeChange('rgb');
                      onColorChange(rgb);
                    }
                  }}
                  className="flex-1 min-h-[44px] px-3 py-2 flex items-center gap-2.5 text-left cursor-pointer min-w-0"
                >
                  <span
                    className="w-5 h-5 rounded-full shrink-0 border border-white/20"
                    style={{ backgroundColor: preset.hex }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-[#E5E7EB] truncate">
                    {label}
                  </span>
                </button>
                {preset.custom && (
                  <button
                    type="button"
                    aria-label={`${t.deletePreset} ${label}`}
                    onClick={() => onDeletePreset(preset.id)}
                    className="min-w-[36px] min-h-[44px] flex items-center justify-center text-[#9CA3B2] hover:text-rose-400 cursor-pointer pr-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
