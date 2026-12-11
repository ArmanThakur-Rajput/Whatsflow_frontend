import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

interface CallPopupNative {
  canDrawOverlays(): Promise<boolean>;
  openOverlaySettings(): void;
  isIgnoringBatteryOptimizations(): Promise<boolean>;
  requestIgnoreBatteryOptimizations(): void;
  setEnabled(enabled: boolean): void;
  isEnabled(): Promise<boolean>;
  getPopupNumber(): Promise<string | null>;
  closePopup(): void;
  openApp(): void;
  minimize(): void;
  setExpanded(expanded: boolean): void;
  setBubbleInfo(label: string, color: string): void;
}

/**
 * Only exists in Android builds that include the withCallPopup plugin.
 * In older builds / iOS / web this is undefined, and everything below is a safe no-op,
 * and every method is called with ?.() so an old build that lacks a newer method (minimize, setExpanded, setBubbleInfo) cannot crash.
 */
const M: CallPopupNative | undefined =
  Platform.OS === 'android' ? (NativeModules as any).CallPopup : undefined;

export const callPopupAvailable = !!M;

export const canDrawOverlays = async () => (M?.canDrawOverlays ? M.canDrawOverlays() : false);
export const openOverlaySettings = () => M?.openOverlaySettings?.();
export const isIgnoringBatteryOptimizations = async () =>
  M?.isIgnoringBatteryOptimizations ? M.isIgnoringBatteryOptimizations() : false;
export const requestIgnoreBatteryOptimizations = () => M?.requestIgnoreBatteryOptimizations?.();
export const setPopupEnabled = (v: boolean) => M?.setEnabled?.(v);
export const isPopupEnabled = async () => (M?.isEnabled ? M.isEnabled() : false);
export const getPopupNumber = async () => (M?.getPopupNumber ? M.getPopupNumber() : null);
export const closePopup = () => M?.closePopup?.();
export const openApp = () => M?.openApp?.();
export const minimizePopup = () => M?.minimize?.();
export const setPopupExpanded = (v: boolean) => M?.setExpanded?.(v);
export const setBubbleInfo = (label: string, color: string) => M?.setBubbleInfo?.(label, color);

export async function hasCallPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const [state, log] = await Promise.all([
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE),
    PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.READ_CALL_LOG),
  ]);
  return state && log;
}

export async function requestCallPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') return false;
  const res = await PermissionsAndroid.requestMultiple([
    PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE,
    PermissionsAndroid.PERMISSIONS.READ_CALL_LOG,
  ]);
  return (
    res[PermissionsAndroid.PERMISSIONS.READ_PHONE_STATE] === PermissionsAndroid.RESULTS.GRANTED &&
    res[PermissionsAndroid.PERMISSIONS.READ_CALL_LOG] === PermissionsAndroid.RESULTS.GRANTED
  );
}

