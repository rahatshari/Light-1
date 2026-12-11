import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getSignalStrengthBars,
  isLikelyLampDevice,
  mergeAndSortScannedDevices,
  ScannedBleDevice,
} from './bleScanUtils';

test('isLikelyLampDevice recognizes common G-lamp and LED chipset names', () => {
  assert.equal(isLikelyLampDevice('ELK-BLEDOM'), true);
  assert.equal(isLikelyLampDevice('G63-BLE'), true);
  assert.equal(isLikelyLampDevice('HappyLighting'), true);
  assert.equal(isLikelyLampDevice('NH-69'), true);
  assert.equal(isLikelyLampDevice('iPhone 15'), false);
  assert.equal(isLikelyLampDevice(null), false);
});

test('getSignalStrengthBars maps RSSI dBm into 0..4 signal bars', () => {
  assert.equal(getSignalStrengthBars(-52), 4);
  assert.equal(getSignalStrengthBars(-68), 3);
  assert.equal(getSignalStrengthBars(-80), 2);
  assert.equal(getSignalStrengthBars(-95), 1);
  assert.equal(getSignalStrengthBars(null), 0);
});

test('mergeAndSortScannedDevices deduplicates by MAC address and ranks lamp devices first', () => {
  let list: ScannedBleDevice[] = [];
  list = mergeAndSortScannedDevices(list, {
    deviceId: 'AA:BB:CC:00:00:01',
    name: null,
    rssi: -50,
    source: 'scan',
    uuids: [],
    lastSeenAt: 100,
  });
  list = mergeAndSortScannedDevices(list, {
    deviceId: 'AA:BB:CC:00:00:02',
    name: 'Samsung TV',
    rssi: -55,
    source: 'scan',
    uuids: [],
    lastSeenAt: 101,
  });
  list = mergeAndSortScannedDevices(list, {
    deviceId: 'aa:bb:cc:00:00:03',
    name: 'G63-Light',
    rssi: -78,
    source: 'bonded',
    uuids: [],
    lastSeenAt: 102,
  });
  // Update existing lamp with live scan RSSI
  list = mergeAndSortScannedDevices(list, {
    deviceId: 'AA:BB:CC:00:00:03',
    name: null,
    rssi: -62,
    source: 'scan',
    uuids: ['0000fff0-0000-1000-8000-00805f9b34fb'],
    lastSeenAt: 105,
  });

  assert.equal(list.length, 3);
  assert.equal(list[0].name, 'G63-Light');
  assert.equal(list[0].rssi, -62);
  assert.equal(list[0].source, 'scan');
  assert.equal(list[0].uuids.length, 1);
  assert.equal(list[1].name, 'Samsung TV');
  assert.equal(list[2].name, null);
});
