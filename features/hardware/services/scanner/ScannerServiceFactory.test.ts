import { Platform } from 'react-native';
import { ScannerServiceFactory, ScannerType } from './ScannerServiceFactory';
import { BluetoothScannerService } from './BluetoothScannerService';
import { BluetoothScannerMockService } from './mock/BluetoothScannerMockService';
import { CameraScannerService } from './CameraScannerService';
import { ElectronScannerService } from './ElectronScannerService';

/**
 * Regression test for the production-web startup crash:
 * "require(...).BleManager is not a constructor".
 *
 * In a production web bundle the dev-only mock flag is off and the app is
 * not running in Electron, so the factory used to fall through to the
 * native branch and construct BluetoothScannerService — but Metro stubs
 * react-native-ble-plx to an empty module on web. The factory must treat
 * browser web like Electron for BLE while keeping the native path on mobile.
 *
 * Note: the @env Jest mock does not define USE_MOCK_SCANNER, so these
 * cases exercise the non-mock (production) branch.
 */
describe('ScannerServiceFactory platform selection', () => {
  const originalOS = Platform.OS;

  function resetFactory(): void {
    (ScannerServiceFactory as unknown as { instance?: ScannerServiceFactory }).instance = undefined;
  }

  function setPlatformOS(os: string): void {
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
  }

  afterEach(() => {
    setPlatformOS(originalOS);
    resetFactory();
  });

  it('does not construct the native BLE service on web', () => {
    setPlatformOS('web');

    const factory = ScannerServiceFactory.getInstance();

    const bluetooth = factory.getService(ScannerType.BLUETOOTH);
    expect(bluetooth).toBeInstanceOf(BluetoothScannerMockService);
    expect(bluetooth).not.toBeInstanceOf(BluetoothScannerService);

    // HID scanners work in a browser via DOM keydown burst detection.
    expect(factory.getService(ScannerType.USB)).toBeInstanceOf(ElectronScannerService);
    expect(factory.getService(ScannerType.QR_HARDWARE)).toBeInstanceOf(ElectronScannerService);

    // Camera is available on web via expo-camera.
    expect(factory.getService(ScannerType.CAMERA)).toBeInstanceOf(CameraScannerService);
  });

  it('still constructs the native BLE service on mobile', () => {
    setPlatformOS('ios');

    const factory = ScannerServiceFactory.getInstance();

    expect(factory.getService(ScannerType.BLUETOOTH)).toBeInstanceOf(BluetoothScannerService);
  });
});
