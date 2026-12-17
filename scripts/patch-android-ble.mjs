import fs from 'node:fs';
import path from 'node:path';

/**
 * Patches @capacitor-community/bluetooth-le's Android Device.kt so budget BLE LED
 * lamp chips (ELK-BLEDOM, JieLi, HappyLighting, G63) that ignore or reject
 * requestMtu(512) do not cause BleClient.connect() to hang until connection timeout.
 */
const deviceKtPath = path.resolve(
  process.cwd(),
  'node_modules/@capacitor-community/bluetooth-le/android/src/main/java/com/capacitorjs/community/plugins/bluetoothle/Device.kt'
);

if (!fs.existsSync(deviceKtPath)) {
  console.log('[patch-android-ble] Device.kt not found; skipping patch.');
  process.exit(0);
}

const original = fs.readFileSync(deviceKtPath, 'utf8');
const marker = 'MTU negotiation timed out; continuing with default MTU.';

if (original.includes(marker)) {
  console.log('[patch-android-ble] Device.kt already patched.');
  process.exit(0);
}

const targetPattern =
  /private fun requestMtu\(mtu: Int\) \{\r?\n\s*Logger\.debug\(TAG, "requestMtu \$mtu"\)\r?\n\s*val result = bluetoothGatt\?\.requestMtu\(mtu\)\r?\n\s*if \(result != true\) \{\r?\n\s*reject\("connect", "Starting requestMtu failed\."\)\r?\n\s*\}\r?\n\s*\}/;

const replacement = `private fun requestMtu(mtu: Int) {
        Logger.debug(TAG, "requestMtu $mtu")
        val result = bluetoothGatt?.requestMtu(mtu)
        if (result != true) {
            Logger.debug(TAG, "Starting requestMtu failed; continuing with default MTU.")
            resolve("connect", "Connected.")
            return
        }
        mainHandler.postDelayed({
            if (connectCallOngoing() && isConnected()) {
                Logger.debug(TAG, "MTU negotiation timed out; continuing with default MTU.")
                resolve("connect", "Connected.")
            }
        }, 2000L)
    }`;

if (!targetPattern.test(original)) {
  console.warn('[patch-android-ble] Could not match requestMtu() in Device.kt; skipping.');
  process.exit(0);
}

const patched = original.replace(targetPattern, replacement);
fs.writeFileSync(deviceKtPath, patched, 'utf8');
console.log('[patch-android-ble] Successfully patched Device.kt with MTU timeout fallback.');
