import React, { useEffect, useRef, useState } from 'react';
import { Power } from 'lucide-react';
import { LIGHTING_SCENES, SceneId } from '../utils/bleProtocols';
import { RgbColor, rgbToHex, sampleSceneColors } from '../utils/colorMath';
import { COPY, Language } from '../utils/i18n';

interface GLampTwinProps {
  lang: Language;
  isOn: boolean;
  color: RgbColor;
  brightness: number;
  activeScene: SceneId;
  effectSpeed: number;
  musicActive: boolean;
  musicLevel: number; // 0..1
  musicColor: RgbColor | null;
  clock24h: boolean;
  hasActiveAlarm: boolean;
  deviceName: string | null;
  activeProtocolLabel: string;
  onTogglePower: () => void;
}

export const GLampTwin: React.FC<GLampTwinProps> = ({
  lang,
  isOn,
  color,
  brightness,
  activeScene,
  effectSpeed,
  musicActive,
  musicLevel,
  musicColor,
  clock24h,
  hasActiveAlarm,
  deviceName,
  activeProtocolLabel,
  onTogglePower,
}) => {
  const t = COPY[lang];
  const stageRef = useRef<HTMLDivElement>(null);
  const [clockText, setClockText] = useState({ main: '12:00', suffix: '' });

  // Update the G-Lamp built-in digital clock every second
  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      let hours = now.getHours();
      const minutes = String(now.getMinutes()).padStart(2, '0');
      let suffix = '';
      if (!clock24h) {
        suffix = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12 || 12;
      }
      setClockText({
        main: `${String(hours).padStart(2, '0')}:${minutes}`,
        suffix,
      });
    };
    updateClock();
    const id = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(id);
  }, [clock24h]);

  // Animate dynamic scenes directly via CSS variables (no React re-render overhead)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const baseOpacity = isOn ? 0.25 + (brightness / 100) * 0.75 : 0;

    if (!isOn) {
      el.style.setProperty('--lamp-primary', '#3B4252');
      el.style.setProperty('--lamp-secondary', '#2B303B');
      el.style.setProperty('--lamp-glow', '0');
      return;
    }

    if (musicActive && musicColor) {
      const primaryHex = rgbToHex(musicColor);
      const dynamicGlow = Math.min(1, baseOpacity * (0.45 + musicLevel * 0.75));
      el.style.setProperty('--lamp-primary', primaryHex);
      el.style.setProperty('--lamp-secondary', primaryHex);
      el.style.setProperty('--lamp-glow', dynamicGlow.toFixed(3));
      return;
    }

    if (activeScene === 'solid') {
      const hex = rgbToHex(color);
      el.style.setProperty('--lamp-primary', hex);
      el.style.setProperty('--lamp-secondary', hex);
      el.style.setProperty('--lamp-glow', baseOpacity.toFixed(3));
      return;
    }

    const scene = LIGHTING_SCENES.find((s) => s.id === activeScene);
    if (!scene) return;

    let rafId = 0;
    let start: number | null = null;
    const cycleMs = Math.max(1200, 9000 - effectSpeed * 75);

    const tick = (now: number) => {
      if (start === null) start = now;
      const elapsed = Math.max(0, now - start);
      const { primary: c1, secondary: c2, frac } = sampleSceneColors(
        scene.colors,
        elapsed,
        cycleMs
      );

      let glowMod = 1;
      if (activeScene === 'breathe') {
        glowMod = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin((elapsed / cycleMs) * Math.PI * 2));
      } else if (activeScene === 'candle') {
        glowMod =
          0.78 +
          0.14 * Math.sin(elapsed * 0.011) +
          0.08 * Math.sin(elapsed * 0.027);
      } else if (activeScene === 'party') {
        glowMod = frac < 0.5 ? 1 : 0.65;
      }

      el.style.setProperty('--lamp-primary', rgbToHex(c1));
      el.style.setProperty('--lamp-secondary', rgbToHex(c2));
      el.style.setProperty('--lamp-glow', (baseOpacity * glowMod).toFixed(3));
      rafId = window.requestAnimationFrame(tick);
    };

    // Paint initial frame immediately so scene color updates without waiting for first rAF
    const initial = sampleSceneColors(scene.colors, 0, cycleMs);
    el.style.setProperty('--lamp-primary', rgbToHex(initial.primary));
    el.style.setProperty('--lamp-secondary', rgbToHex(initial.secondary));
    el.style.setProperty('--lamp-glow', baseOpacity.toFixed(3));

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isOn, color, brightness, activeScene, effectSpeed, musicActive, musicLevel, musicColor]);

  const currentHex = rgbToHex(color);
  const activeSceneMeta = LIGHTING_SCENES.find((s) => s.id === activeScene);
  const sceneLabel = activeSceneMeta
    ? lang === 'bn'
      ? activeSceneMeta.nameBn
      : activeSceneMeta.nameEn
    : currentHex;

  return (
    <section
      ref={stageRef}
      data-testid="glamp-stage"
      data-power={isOn ? 'on' : 'off'}
      data-hex={currentHex}
      data-scene={activeScene}
      aria-label="G-Lamp hardware preview"
      className="relative flex-1 h-full flex flex-col items-center justify-between rounded-2xl bg-[#14171F] border border-white/[0.08] p-6 lg:p-8 overflow-hidden"
      style={
        {
          '--lamp-primary': currentHex,
          '--lamp-secondary': currentHex,
          '--lamp-glow': isOn ? (0.25 + (brightness / 100) * 0.75).toFixed(3) : '0',
        } as React.CSSProperties
      }
    >
      {/* Ambient diffused studio light cast by the G-Lamp onto the wall behind it */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: 'calc(var(--lamp-glow) * 0.34)',
          background:
            'radial-gradient(circle at 50% 44%, var(--lamp-primary) 0%, transparent 64%)',
        }}
      />

      {/* Top quiet unboxed hardware metadata */}
      <div className="relative z-10 w-full flex items-center justify-between gap-4 text-xs text-[#9CA3B2]">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-medium text-[#E5E7EB] truncate">
            {deviceName ?? t.previewMode}
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{activeProtocolLabel}</span>
        </div>
        <div className="font-mono tabular-nums text-[#E5E7EB] shrink-0">
          {isOn ? `${brightness}%` : t.powerOff}
        </div>
      </div>

      {/* Sculpted G-Lamp Hardware Twin SVG */}
      <div className="relative z-10 my-5 lg:my-8 w-full max-w-[320px] aspect-square flex items-center justify-center">
        {/* Desk reflection pool */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-[74%] h-7 rounded-full blur-xl transition-opacity duration-300"
          style={{
            opacity: 'calc(var(--lamp-glow) * 0.55)',
            background: 'var(--lamp-primary)',
          }}
        />

        <svg
          viewBox="0 0 340 340"
          className="w-full h-full drop-shadow-[0_18px_28px_rgba(0,0,0,0.6)]"
          role="img"
          aria-label="G-Shape Smart Atmosphere Lamp"
        >
          <defs>
            <linearGradient id="lamp-casing-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#F8FAFC" />
              <stop offset="52%" stopColor="#E6EAF0" />
              <stop offset="100%" stopColor="#C9D0DB" />
            </linearGradient>
            <linearGradient id="lamp-casing-inner" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#CBD2DD" />
              <stop offset="100%" stopColor="#F1F5F9" />
            </linearGradient>
            <linearGradient id="lamp-led-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" style={{ stopColor: 'var(--lamp-primary)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--lamp-secondary)' }} />
            </linearGradient>
            <filter id="led-bloom" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="8" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Left & Right Angled White Support Feet (matching user's photo) */}
          <g fill="url(#lamp-casing-grad)" stroke="#AEB6C4" strokeWidth="1.2">
            <path d="M 103 272 L 88 308 Q 92 314 101 312 L 122 281 Z" />
            <path d="M 237 272 L 252 308 Q 248 314 239 312 L 218 281 Z" />
          </g>

          {/* Rear Circular Speaker & Charging Pad Housing behind the inner arm */}
          <circle
            cx="154"
            cy="196"
            r="34"
            fill="#DCE2EB"
            stroke="#B6BFCE"
            strokeWidth="1.5"
          />
          <circle cx="154" cy="196" r="24" fill="#CBD3DF" opacity="0.65" />

          {/* Outer Luminous Halo behind the G-ring when ON */}
          <path
            d="M 274 148 A 112 112 0 1 0 264 226"
            fill="none"
            stroke="url(#lamp-led-grad)"
            strokeWidth="38"
            strokeLinecap="round"
            filter="url(#led-bloom)"
            style={{
              opacity: 'calc(var(--lamp-glow) * 0.52)',
              transition: 'opacity 200ms ease',
            }}
          />

          {/* Main Matte-White Sculpted G-Ring Outer Casing */}
          <path
            d="M 274 148 A 112 112 0 1 0 264 226"
            fill="none"
            stroke="url(#lamp-casing-grad)"
            strokeWidth="44"
            strokeLinecap="round"
          />

          {/* Subtle bevel highlight along outer edge */}
          <path
            d="M 274 148 A 112 112 0 1 0 264 226"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.6"
          />

          {/* Recessed Translucent LED Light Diffuser Strip inside the G-Arch */}
          <path
            d="M 262 149 A 99 99 0 1 0 253 219"
            fill="none"
            stroke={isOn ? 'url(#lamp-led-grad)' : '#94A3B8'}
            strokeWidth="14"
            strokeLinecap="round"
            filter={isOn ? 'url(#led-bloom)' : undefined}
            style={{
              opacity: isOn ? 'calc(0.45 + var(--lamp-glow) * 0.55)' : 0.25,
              transition: 'opacity 180ms ease',
            }}
          />

          {/* Inner Crisp Specular Core on the Diffuser when lit */}
          {isOn && (
            <path
              d="M 262 149 A 99 99 0 1 0 253 219"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3.5"
              strokeLinecap="round"
              style={{
                opacity: 'calc(var(--lamp-glow) * 0.6)',
              }}
            />
          )}

          {/* Inner Horizontal-Tilted Crossbar Arm (with digital clock & dark power ring, matching photo) */}
          <g>
            {/* Crossbar white body connecting from lower-right curve into center */}
            <path
              d="M 268 214 L 154 166 Q 134 159 126 177 Q 119 195 139 203 L 248 248 Q 272 256 278 235 Q 282 221 268 214 Z"
              fill="url(#lamp-casing-inner)"
              stroke="#B4BDCC"
              strokeWidth="1.4"
            />

            {/* Dark Glass Digital Clock Display Window */}
            <g transform="translate(137, 175) rotate(22.5)">
              <rect
                x="0"
                y="0"
                width="82"
                height="26"
                rx="6"
                fill="#11141B"
                stroke="#2A303E"
                strokeWidth="1.2"
              />
              {/* Crisp LED Clock Digits */}
              <text
                x="41"
                y="18"
                textAnchor="middle"
                fill={isOn ? '#F8FAFC' : '#64748B'}
                fontFamily="JetBrains Mono, monospace"
                fontSize="14.5"
                fontWeight="600"
                letterSpacing="1.2"
              >
                {clockText.main}
              </text>
              {clockText.suffix && (
                <text
                  x="74"
                  y="10"
                  textAnchor="end"
                  fill={isOn ? '#CBD5E1' : '#475569'}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="5.5"
                  fontWeight="600"
                >
                  {clockText.suffix}
                </text>
              )}
              {hasActiveAlarm && (
                <circle cx="8" cy="8" r="2.2" fill="#F59E0B" />
              )}
            </g>

            {/* Distinctive Dark Circular Control Ring on the right elbow (clickable power trigger) */}
            <g
              role="button"
              tabIndex={0}
              aria-label={t.togglePower}
              onClick={onTogglePower}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onTogglePower();
                }
              }}
              className="cursor-pointer focus:outline-none"
            >
              <circle
                cx="236"
                cy="226"
                r="16"
                fill="#272C36"
                stroke="#181C24"
                strokeWidth="1.5"
              />
              <circle
                cx="236"
                cy="226"
                r="9.5"
                fill={isOn ? '#F4F6FA' : '#CBD5E1'}
              />
              {/* Tiny glowing center indicator when powered on */}
              <circle
                cx="236"
                cy="226"
                r="3"
                fill={isOn ? 'var(--lamp-primary)' : '#64748B'}
              />
            </g>
          </g>
        </svg>
      </div>

      {/* Primary Power Control & Quiet Active Reading */}
      <div className="relative z-10 w-full flex items-center justify-between gap-4 pt-4 border-t border-white/[0.08]">
        <div className="min-w-0">
          <div className="text-sm font-semibold text-[#F4F5F7] truncate">
            {isOn ? t.powerOn : t.powerOff}
          </div>
          <div className="flex items-center gap-2 text-xs text-[#9CA3B2] mt-0.5 font-mono tabular-nums">
            <span
              className="inline-block w-2.5 h-2.5 rounded-full shrink-0 border border-white/20"
              style={{
                background: !isOn
                  ? '#334155'
                  : activeSceneMeta
                    ? `linear-gradient(135deg, ${activeSceneMeta.colors[0]}, ${activeSceneMeta.colors[1] ?? activeSceneMeta.colors[0]})`
                    : currentHex,
              }}
              aria-hidden="true"
            />
            <span className="truncate">{sceneLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{clockText.main}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onTogglePower}
          aria-pressed={isOn}
          aria-label={t.togglePower}
          className={`min-h-[44px] px-5 py-2.5 rounded-xl font-medium text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
            isOn
              ? 'bg-[#F4F5F7] text-[#0E1014] hover:bg-white'
              : 'bg-[#232732] text-[#F4F5F7] hover:bg-[#2E3342]'
          }`}
        >
          <Power className="w-4 h-4" aria-hidden="true" />
          <span>{isOn ? t.turnOff : t.turnOn}</span>
        </button>
      </div>
    </section>
  );
};
