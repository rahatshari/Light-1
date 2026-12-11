import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Mic, MicOff, Play, Square } from 'lucide-react';
import { hexToRgb, RgbColor } from '../utils/colorMath';
import { COPY, Language } from '../utils/i18n';

export type MusicPaletteId = 'warm' | 'rainbow' | 'ocean';

const MUSIC_PALETTES: Record<MusicPaletteId, string[]> = {
  warm: ['#FF4D1A', '#FF8A3D', '#FFD07B', '#F43F5E'],
  rainbow: ['#F43F5E', '#F59E0B', '#10B981', '#38BDF8', '#A855F7'],
  ocean: ['#0284C7', '#06B6D4', '#38BDF8', '#34D399'],
};

interface MusicSyncPanelProps {
  lang: Language;
  musicMode: 'off' | 'mic' | 'demo';
  sensitivity: number;
  palette: MusicPaletteId;
  onModeChange: (mode: 'off' | 'mic' | 'demo') => void;
  onSensitivityChange: (value: number) => void;
  onPaletteChange: (palette: MusicPaletteId) => void;
  onAudioFrame: (level: number, color: RgbColor) => void;
}

export const MusicSyncPanel: React.FC<MusicSyncPanelProps> = ({
  lang,
  musicMode,
  sensitivity,
  palette,
  onModeChange,
  onSensitivityChange,
  onPaletteChange,
  onAudioFrame,
}) => {
  const t = COPY[lang];
  const [micError, setMicError] = useState<string | null>(null);
  const [bars, setBars] = useState<number[]>(() => Array(16).fill(12));
  const [energyPercent, setEnergyPercent] = useState(0);

  const onAudioFrameRef = useRef(onAudioFrame);
  onAudioFrameRef.current = onAudioFrame;
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;
  const paletteRef = useRef(palette);
  paletteRef.current = palette;

  // Real microphone Web Audio API or rhythmic beat demo loop
  useEffect(() => {
    if (musicMode === 'off') {
      setBars(Array(16).fill(10));
      setEnergyPercent(0);
      return;
    }

    let cancelled = false;
    let timerId: number | null = null;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;

    const pickColorForEnergy = (level: number, tickIdx: number): RgbColor => {
      const swatches = MUSIC_PALETTES[paletteRef.current];
      const idx =
        Math.floor(level * (swatches.length - 0.01) + tickIdx * 0.08) % swatches.length;
      return hexToRgb(swatches[idx]) ?? { r: 255, g: 138, b: 61 };
    };

    if (musicMode === 'demo') {
      setMicError(null);
      let step = 0;
      timerId = window.setInterval(() => {
        if (cancelled) return;
        step += 1;
        const sens = 0.5 + (sensitivityRef.current / 100) * 1.1;
        // 120 BPM rhythmic kick + melodic contour
        const beat = Math.pow(Math.max(0, Math.sin(step * 0.55)), 4);
        const sub = 0.25 + 0.2 * Math.sin(step * 0.19);
        const level = Math.min(1, (beat * 0.72 + sub) * sens);

        const nextBars = Array.from({ length: 16 }, (_, i) => {
          const bandWeight = 1 - Math.abs(i - 5) / 14;
          const wave = 0.5 + 0.5 * Math.sin(step * 0.42 + i * 0.65);
          return Math.round(Math.min(100, Math.max(8, (level * bandWeight * 78 + wave * 28))));
        });

        setBars(nextBars);
        setEnergyPercent(Math.round(level * 100));
        onAudioFrameRef.current(level, pickColorForEnergy(level, step));
      }, 90);

      return () => {
        cancelled = true;
        if (timerId !== null) window.clearInterval(timerId);
      };
    }

    // Real Microphone Mode via Web Audio API
    const startMic = async () => {
      try {
        setMicError(null);
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('NO_MEDIA_DEVICES');
        }
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        audioCtx = new AudioCtor();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        source.connect(analyser);

        const freqData = new Uint8Array(analyser.frequencyBinCount);
        let tick = 0;

        timerId = window.setInterval(() => {
          if (cancelled) return;
          tick += 1;
          analyser.getByteFrequencyData(freqData);
          const sens = 0.5 + (sensitivityRef.current / 100) * 1.4;
          let sum = 0;
          const nextBars: number[] = [];
          for (let i = 0; i < 16; i++) {
            const val = freqData[i] ?? 0;
            sum += val;
            nextBars.push(Math.max(8, Math.min(100, Math.round((val / 255) * 100 * sens))));
          }
          const level = Math.min(1, (sum / (16 * 255)) * sens);
          setBars(nextBars);
          setEnergyPercent(Math.round(level * 100));
          onAudioFrameRef.current(level, pickColorForEnergy(level, tick));
        }, 90);
      } catch {
        if (!cancelled) {
          setMicError(t.micDenied);
          onModeChange('off');
        }
      }
    };

    startMic();

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearInterval(timerId);
      if (stream) stream.getTracks().forEach((tr) => tr.stop());
      if (audioCtx && audioCtx.state !== 'closed') {
        audioCtx.close().catch(() => undefined);
      }
    };
  }, [musicMode, onModeChange, t.micDenied]);

  const activePaletteSwatches = MUSIC_PALETTES[palette];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#F4F5F7]">{t.musicTitle}</h2>
        <p className="text-sm text-[#9CA3B2] mt-1">{t.musicDesc}</p>
      </div>

      {/* Equalizer Visualizer */}
      <div className="rounded-xl bg-[#10131A] border border-white/[0.08] p-5">
        <div className="flex items-center justify-between text-xs text-[#9CA3B2] mb-4">
          <span className="flex items-center gap-2">
            <AudioLines className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <span>{t.audioLevel}</span>
          </span>
          <span className="font-mono tabular-nums text-[#F4F5F7] font-medium">
            {energyPercent}%
          </span>
        </div>

        <div
          aria-hidden="true"
          className="h-28 flex items-end justify-between gap-1.5"
        >
          {bars.map((height, idx) => {
            const swatch = activePaletteSwatches[idx % activePaletteSwatches.length];
            return (
              <div
                key={idx}
                className="flex-1 rounded-t-sm transition-[transform] duration-100 origin-bottom"
                style={{
                  height: '100%',
                  transform: `scaleY(${Math.max(0.08, height / 100)})`,
                  backgroundColor: musicMode === 'off' ? '#2B3140' : swatch,
                }}
              />
            );
          })}
        </div>
      </div>

      {/* Primary Action Controls: Microphone + Beat Demo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => onModeChange(musicMode === 'mic' ? 'off' : 'mic')}
          className={`min-h-[48px] px-4 py-3 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            musicMode === 'mic'
              ? 'bg-rose-500/90 hover:bg-rose-500 text-white'
              : 'bg-[#F4F5F7] hover:bg-white text-[#0E1014]'
          }`}
        >
          {musicMode === 'mic' ? (
            <MicOff className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Mic className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{musicMode === 'mic' ? t.stopMic : t.startMic}</span>
        </button>

        <button
          type="button"
          onClick={() => onModeChange(musicMode === 'demo' ? 'off' : 'demo')}
          className={`min-h-[48px] px-4 py-3 rounded-xl font-medium text-sm flex items-center justify-center gap-2 border transition-colors whitespace-nowrap cursor-pointer ${
            musicMode === 'demo'
              ? 'bg-amber-400/15 border-amber-400/60 text-amber-200'
              : 'bg-[#10131A] border-white/[0.1] text-[#E5E7EB] hover:bg-[#1A1F2B]'
          }`}
        >
          {musicMode === 'demo' ? (
            <Square className="w-4 h-4" aria-hidden="true" />
          ) : (
            <Play className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{musicMode === 'demo' ? t.beatDemoStop : t.beatDemoStart}</span>
        </button>
      </div>

      {micError && (
        <p role="alert" className="text-xs text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl px-4 py-3">
          {micError}
        </p>
      )}

      {/* Sensitivity & Reactive Palette */}
      <div className="pt-5 border-t border-white/[0.08] space-y-5">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-sm">
            <label htmlFor="mic-sensitivity" className="font-medium text-[#E5E7EB]">
              {t.sensitivity}
            </label>
            <span className="font-mono tabular-nums text-[#F4F5F7] font-semibold">
              {sensitivity}%
            </span>
          </div>
          <input
            id="mic-sensitivity"
            type="range"
            min={10}
            max={100}
            value={sensitivity}
            onChange={(e) => onSensitivityChange(Number(e.target.value))}
            className="hardware-slider"
          />
        </div>

        <div className="space-y-2.5">
          <div className="text-sm font-medium text-[#E5E7EB]">{t.musicPalette}</div>
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { id: 'warm', label: t.paletteWarm },
                { id: 'rainbow', label: t.paletteRainbow },
                { id: 'ocean', label: t.paletteOcean },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={palette === item.id}
                onClick={() => onPaletteChange(item.id)}
                className={`min-h-[48px] px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  palette === item.id
                    ? 'bg-[#202430] border-amber-400/70'
                    : 'bg-[#10131A] border-white/[0.08] hover:border-white/20'
                }`}
              >
                <div
                  aria-hidden="true"
                  className="h-1.5 rounded-full mb-2"
                  style={{
                    background: `linear-gradient(90deg, ${MUSIC_PALETTES[item.id].join(', ')})`,
                  }}
                />
                <span className="text-xs font-medium text-[#E5E7EB] whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
