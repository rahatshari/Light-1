import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  formatCountdown,
  hexToRgb,
  hsvToRgb,
  kelvinToRgb,
  rgbToHex,
  rgbToHsv,
  sampleSceneColors,
  scaleRgbBrightness,
} from './colorMath';

test('clamp handles bounds and NaN safely', () => {
  assert.equal(clamp(150, 0, 100), 100);
  assert.equal(clamp(-10, 0, 100), 0);
  assert.equal(clamp(Number.NaN, 5, 20), 5);
});

test('rgbToHex and hexToRgb round-trip accurately', () => {
  const rgb = { r: 255, g: 138, b: 61 };
  const hex = rgbToHex(rgb);
  assert.equal(hex, '#FF8A3D');
  assert.deepEqual(hexToRgb(hex), rgb);
  assert.equal(hexToRgb('invalid'), null);
  assert.equal(hexToRgb('#FFF'), null);
});

test('hsvToRgb and rgbToHsv handle primary hues and wrapping', () => {
  assert.deepEqual(hsvToRgb({ h: 0, s: 100, v: 100 }), { r: 255, g: 0, b: 0 });
  assert.deepEqual(hsvToRgb({ h: 120, s: 100, v: 100 }), { r: 0, g: 255, b: 0 });
  assert.deepEqual(hsvToRgb({ h: 240, s: 100, v: 100 }), { r: 0, g: 0, b: 255 });
  assert.deepEqual(hsvToRgb({ h: 360, s: 100, v: 100 }), { r: 255, g: 0, b: 0 });
  assert.deepEqual(rgbToHsv({ r: 0, g: 255, b: 255 }), { h: 180, s: 100, v: 100 });
});

test('kelvinToRgb returns warmer red-heavy values at 2700K and balanced white at 6500K', () => {
  const warm = kelvinToRgb(2700);
  const daylight = kelvinToRgb(6500);
  assert.equal(warm.r, 255);
  assert.ok(warm.b < warm.g && warm.g < warm.r);
  assert.ok(daylight.r >= 245 && daylight.g >= 245 && daylight.b >= 245);
});

test('scaleRgbBrightness scales channels proportionally', () => {
  assert.deepEqual(scaleRgbBrightness({ r: 200, g: 100, b: 50 }, 50), {
    r: 100,
    g: 50,
    b: 25,
  });
});

test('formatCountdown formats mm:ss and hh:mm:ss cleanly', () => {
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(95), '01:35');
  assert.equal(formatCountdown(3665), '01:01:05');
});

test('sampleSceneColors safely handles negative, zero, and wrapped elapsed timestamps', () => {
  const palette = ['#10B981', '#06B6D4', '#6366F1'];
  const neg = sampleSceneColors(palette, -50, 3000);
  assert.equal(rgbToHex(neg.primary), '#10B981');
  const mid = sampleSceneColors(palette, 1000, 3000);
  assert.equal(rgbToHex(mid.primary), '#06B6D4');
  const empty = sampleSceneColors([], 500, 3000);
  assert.equal(rgbToHex(empty.primary), '#FF8A3D');
});
