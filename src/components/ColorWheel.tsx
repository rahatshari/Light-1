import React, { useCallback, useEffect, useRef } from 'react';
import { hsvToRgb, RgbColor, rgbToHsv } from '../utils/colorMath';

interface ColorWheelProps {
  color: RgbColor;
  disabled?: boolean;
  onChange: (color: RgbColor) => void;
  ariaLabel: string;
}

export const ColorWheel: React.FC<ColorWheelProps> = ({
  color,
  disabled = false,
  onChange,
  ariaLabel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const draggingRef = useRef(false);
  const size = 224;
  const radius = size / 2;

  // Draw crisp HSV radial color wheel once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const image = ctx.createImageData(size, size);
    const data = image.data;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = x - radius;
        const dy = y - radius;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const idx = (y * size + x) * 4;

        if (dist <= radius) {
          const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
          const hue = (angle + 360) % 360;
          const sat = Math.min(100, (dist / radius) * 100);
          const rgb = hsvToRgb({ h: hue, s: sat, v: 100 });
          const edgeAlpha = dist > radius - 1.5 ? Math.max(0, (radius - dist) / 1.5) : 1;
          data[idx] = rgb.r;
          data[idx + 1] = rgb.g;
          data[idx + 2] = rgb.b;
          data[idx + 3] = Math.round(edgeAlpha * 255);
        } else {
          data[idx + 3] = 0;
        }
      }
    }
    ctx.putImageData(image, 0, 0);
  }, [radius, size]);

  const pickColorFromClientPoint = useCallback(
    (clientX: number, clientY: number) => {
      if (disabled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const maxR = rect.width / 2;
      const dist = Math.min(maxR, Math.sqrt(dx * dx + dy * dy));
      const hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
      const sat = (dist / maxR) * 100;
      onChange(hsvToRgb({ h: hue, s: sat, v: 100 }));
    },
    [disabled, onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled) return;
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    pickColorFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current || disabled) return;
    pickColorFromClientPoint(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    const hsv = rgbToHsv(color);
    let nextH = hsv.h;
    let nextS = hsv.s;
    if (e.key === 'ArrowRight') nextH = (hsv.h + 12) % 360;
    else if (e.key === 'ArrowLeft') nextH = (hsv.h + 348) % 360;
    else if (e.key === 'ArrowUp') nextS = Math.min(100, hsv.s + 10);
    else if (e.key === 'ArrowDown') nextS = Math.max(0, hsv.s - 10);
    else return;
    e.preventDefault();
    onChange(hsvToRgb({ h: nextH, s: nextS, v: 100 }));
  };

  const hsv = rgbToHsv(color);
  const angleRad = (hsv.h * Math.PI) / 180;
  const thumbDist = (hsv.s / 100) * (radius - 10);
  const thumbX = radius + Math.cos(angleRad) * thumbDist;
  const thumbY = radius + Math.sin(angleRad) * thumbDist;

  return (
    <div
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={hsv.h}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onKeyDown={handleKeyDown}
      className={`relative mx-auto select-none touch-none rounded-full p-1 border border-white/[0.1] bg-[#10131A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-crosshair'
      }`}
      style={{ width: size + 10, height: size + 10 }}
    >
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        className="block rounded-full"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute w-6 h-6 -ml-3 -mt-3 rounded-full border-[3px] border-white shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
        style={{
          left: thumbX + 4,
          top: thumbY + 4,
          backgroundColor: `rgb(${color.r}, ${color.g}, ${color.b})`,
        }}
      />
    </div>
  );
};
