import React from 'react';
import { Gauge, RotateCcw } from 'lucide-react';
import { LIGHTING_SCENES, LightingScene, SceneId } from '../utils/bleProtocols';
import { COPY, Language } from '../utils/i18n';

interface ScenesPanelProps {
  lang: Language;
  isOn: boolean;
  activeScene: SceneId;
  effectSpeed: number;
  onSelectScene: (scene: LightingScene) => void;
  onClearScene: () => void;
  onSpeedChange: (speed: number) => void;
}

export const ScenesPanel: React.FC<ScenesPanelProps> = ({
  lang,
  isOn,
  activeScene,
  effectSpeed,
  onSelectScene,
  onClearScene,
  onSpeedChange,
}) => {
  const t = COPY[lang];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F4F5F7]">{t.scenesTitle}</h2>
          <p className="text-sm text-[#9CA3B2] mt-1">{t.scenesDesc}</p>
        </div>
        {activeScene !== 'solid' && (
          <button
            type="button"
            onClick={onClearScene}
            className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#232732] hover:bg-[#2C3240] text-xs font-medium text-[#F4F5F7] flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.solidReturn}</span>
          </button>
        )}
      </div>

      {/* 8 Curated Lighting Effect Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {LIGHTING_SCENES.map((scene) => {
          const isSelected = activeScene === scene.id;
          const title = lang === 'bn' ? scene.nameBn : scene.nameEn;
          const subtitle = lang === 'bn' ? scene.subtitleBn : scene.subtitleEn;
          const gradient = `linear-gradient(90deg, ${scene.colors.join(', ')})`;

          return (
            <button
              key={scene.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectScene(scene)}
              className={`min-h-[76px] p-4 rounded-xl border text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                isSelected
                  ? 'bg-[#202430] border-amber-400/75'
                  : 'bg-[#10131A] border-white/[0.08] hover:border-white/20 hover:bg-[#171B25]'
              }`}
            >
              <div
                aria-hidden="true"
                className="h-2 w-full rounded-full mb-3"
                style={{ background: gradient }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[#F4F5F7]">{title}</span>
                <span className="font-mono text-[11px] text-[#9CA3B2] tabular-nums">
                  0x{scene.elkModeByte.toString(16).toUpperCase()}
                </span>
              </div>
              <p className="text-xs text-[#9CA3B2] mt-1 line-clamp-1">{subtitle}</p>
            </button>
          );
        })}
      </div>

      {/* Effect Speed Slider */}
      <div className="pt-5 border-t border-white/[0.08] space-y-3">
        <div className="flex items-center justify-between">
          <label
            htmlFor="effect-speed-slider"
            className="flex items-center gap-2 text-sm font-medium text-[#E5E7EB]"
          >
            <Gauge className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>{t.effectSpeed}</span>
          </label>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#F4F5F7]">
            {effectSpeed}%
          </span>
        </div>

        <input
          id="effect-speed-slider"
          type="range"
          min={1}
          max={100}
          value={effectSpeed}
          disabled={!isOn}
          onChange={(e) => onSpeedChange(Number(e.target.value))}
          className="hardware-slider"
        />

        <div className="flex items-center justify-between text-xs text-[#9CA3B2]">
          <span>{t.slow}</span>
          <span>{t.fast}</span>
        </div>
      </div>
    </div>
  );
};
