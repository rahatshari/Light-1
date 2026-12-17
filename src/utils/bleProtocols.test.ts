import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectProtocolFromServices,
  encodeBrightnessPacket,
  encodeColorPacket,
  encodePowerPacket,
  encodeScenePacket,
  encodeTimeSyncPacket,
  formatBytesHex,
  LIGHTING_SCENES,
  parseHexCommand,
  pickBestNotifyCharacteristic,
  pickBestWritableCharacteristic,
  validateAlarmInput,
} from './bleProtocols';

test('ELK-BLEDOM power, color, brightness, and time packets match protocol spec', () => {
  assert.equal(
    formatBytesHex(encodePowerPacket('elk_bledom', true)),
    '7E 00 04 F0 00 01 FF 00 EF'
  );
  assert.equal(
    formatBytesHex(encodePowerPacket('elk_bledom', false)),
    '7E 00 04 00 00 00 FF 00 EF'
  );
  assert.equal(
    formatBytesHex(encodeColorPacket('elk_bledom', { r: 255, g: 128, b: 0 })),
    '7E 00 05 03 FF 80 00 00 EF'
  );
  assert.equal(
    formatBytesHex(encodeBrightnessPacket('elk_bledom', 80, { r: 255, g: 255, b: 255 })),
    '7E 00 01 50 00 00 00 00 EF'
  );

  // Wednesday 14:30:05 -> weekday 3
  const date = new Date(2026, 11, 9, 14, 30, 5);
  assert.equal(
    formatBytesHex(encodeTimeSyncPacket('elk_bledom', date)),
    '7E 00 83 0E 1E 05 03 00 EF'
  );
});

test('HappyLighting protocol encodes 3-byte power, 7-byte RGB, and 4-byte scene packets', () => {
  assert.equal(formatBytesHex(encodePowerPacket('happy_lighting', true)), 'CC 23 33');
  assert.equal(formatBytesHex(encodePowerPacket('happy_lighting', false)), 'CC 24 33');
  assert.equal(
    formatBytesHex(encodeColorPacket('happy_lighting', { r: 16, g: 32, b: 48 })),
    '56 10 20 30 00 F0 AA'
  );

  const sunrise = LIGHTING_SCENES[0];
  const scenePacket = encodeScenePacket('happy_lighting', sunrise, 100);
  assert.equal(scenePacket.length, 4);
  assert.equal(scenePacket[0], 0xbb);
  assert.equal(scenePacket[1], sunrise.happyModeByte);
  assert.equal(scenePacket[2], 1);
  assert.equal(scenePacket[3], 0x44);
});

test('parseHexCommand parses spaced, prefixed, and compact hex commands and rejects invalid input', () => {
  assert.deepEqual(Array.from(parseHexCommand('7E 00 04 F0')!), [0x7e, 0x00, 0x04, 0xf0]);
  assert.deepEqual(Array.from(parseHexCommand('0xCC, 0x23, 0x33')!), [0xcc, 0x23, 0x33]);
  assert.deepEqual(Array.from(parseHexCommand('CC2433')!), [0xcc, 0x24, 0x33]);
  assert.equal(parseHexCommand(''), null);
  assert.equal(parseHexCommand('ABC'), null);
  assert.equal(parseHexCommand('ZZ 11'), null);
});

test('detectProtocolFromServices maps known BLE UUIDs to chipset profiles', () => {
  assert.equal(
    detectProtocolFromServices(['0000fff0-0000-1000-8000-00805f9b34fb']),
    'elk_bledom'
  );
  assert.equal(
    detectProtocolFromServices(['0000ffd5-0000-1000-8000-00805f9b34fb']),
    'happy_lighting'
  );
  assert.equal(
    detectProtocolFromServices(['0000ae30-0000-1000-8000-00805f9b34fb']),
    'jieli_ilink'
  );
  assert.equal(
    detectProtocolFromServices(['0000ffe5-0000-1000-8000-00805f9b34fb']),
    'magic_led'
  );
  assert.equal(
    detectProtocolFromServices(['00001800-0000-1000-8000-00805f9b34fb']),
    'custom'
  );
});

test('JieLi / iLink protocol encodes checksummed power and RGB frames', () => {
  assert.equal(formatBytesHex(encodePowerPacket('jieli_ilink', true)), '55 AA 01 08 01 01 0B');
  assert.equal(
    formatBytesHex(encodeColorPacket('jieli_ilink', { r: 255, g: 0, b: 0 })),
    '55 AA 03 08 03 FF 00 00 0D'
  );
});

test('validateAlarmInput enforces valid HH:MM format and non-empty label', () => {
  assert.deepEqual(validateAlarmInput('07:30', 'সকালের ঘুম ভাঙানো'), { valid: true });
  assert.deepEqual(validateAlarmInput('25:99', 'Morning'), {
    valid: false,
    errorKey: 'invalid_time',
  });
  assert.deepEqual(validateAlarmInput('07:30', '   '), {
    valid: false,
    errorKey: 'empty_label',
  });
});

test('pickBestWritableCharacteristic skips Generic Access 0x1800 in favor of vendor LED service', () => {
  const discovered = [
    {
      serviceUuid: '00001800-0000-1000-8000-00805f9b34fb',
      characteristicUuid: '00002a00-0000-1000-8000-00805f9b34fb',
      canWrite: true,
      canWriteWithoutResponse: false,
      canNotify: false,
    },
    {
      serviceUuid: '00001801-0000-1000-8000-00805f9b34fb',
      characteristicUuid: '00002a05-0000-1000-8000-00805f9b34fb',
      canWrite: false,
      canWriteWithoutResponse: false,
      canNotify: true,
    },
    {
      serviceUuid: '0000ff00-0000-1000-8000-00805f9b34fb',
      characteristicUuid: '0000ff01-0000-1000-8000-00805f9b34fb',
      canWrite: true,
      canWriteWithoutResponse: true,
      canNotify: false,
    },
    {
      serviceUuid: '0000ff00-0000-1000-8000-00805f9b34fb',
      characteristicUuid: '0000ff02-0000-1000-8000-00805f9b34fb',
      canWrite: false,
      canWriteWithoutResponse: false,
      canNotify: true,
    },
  ];

  const writeChar = pickBestWritableCharacteristic(discovered, 'custom');
  assert.equal(writeChar?.characteristicUuid, '0000ff01-0000-1000-8000-00805f9b34fb');

  const notifyChar = pickBestNotifyCharacteristic(discovered, writeChar);
  assert.equal(notifyChar?.characteristicUuid, '0000ff02-0000-1000-8000-00805f9b34fb');
});
