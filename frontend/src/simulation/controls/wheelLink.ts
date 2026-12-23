import { create } from 'zustand';
import { useSettings } from '../../stores/settingsStore';
import type { WheelConfig } from './GamepadControls';
import { connectedPads } from './pads';
import { configFromProfile, parseIds, profileFor } from './wheelProfiles';

/**
 * Plug and play for steering wheels, pedals and game controllers: notices what is plugged in, applies
 * the settings remembered for that device (or its built-in profile), and says what to do when the wheel is
 * there but cannot be used yet: driver missing, console mode, or an unknown layout.
 */
export interface Maker {
  name: string;
  software: string;
  url: string;
}
/** USB vendor → where its driver comes from (makers' own sites). */
export const MAKERS: Record<string, Maker> = {
  '046d': { name: 'Logitech', software: 'Logitech G HUB', url: 'https://www.logitechg.com/innovation/g-hub.html' },
  '0eb7': { name: 'Fanatec', software: 'Fanatec App', url: 'https://fanatec.com/app' },
  '044f': { name: 'Thrustmaster', software: 'Thrustmaster driver', url: 'https://support.thrustmaster.com/' },
  '346e': { name: 'MOZA', software: 'MOZA Pit House', url: 'https://mozaracing.com/' },
  '3670': { name: 'Simagic', software: 'SimPro Manager', url: 'https://simagic.com/pages/download-center' },
  '0f0d': { name: 'HORI', software: 'HORI driver', url: 'https://hori.jp/' },
  '11ff': { name: 'PXN', software: 'PXN driver', url: 'https://www.e-pxn.com/support' },
};
/** Logitech wheels that have not been switched to PC mode: their driver does that (or the switch on the wheel). */
const CONSOLE_MODE: Record<string, string> = { c294: 'Logitech', c260: 'G29', c261: 'G920', c267: 'G923', c26d: 'G923' };

/** Logitech also makes mice and keyboards: only these product numbers are wheels. */
const LOGITECH_WHEELS = ['c24f', 'c262', 'c266', 'c268', 'c26e', 'c272', 'c29b', 'c299', 'c29a', 'c298', 'c295', 'ca03', ...Object.keys(CONSOLE_MODE)];
const isWheel = (d: { vendor: string; product: string }) => !!MAKERS[d.vendor] && (d.vendor !== '046d' || LOGITECH_WHEELS.includes(d.product));

export type LinkState =
  /** Working. */
  | { kind: 'ready'; name: string }
  /** Works, but the pedals must be shown once (layout differs between models). */
  | { kind: 'setup'; name: string }
  /** Seen on USB, but no usable signals: driver missing or console mode. */
  | { kind: 'driver'; name: string; maker?: Maker; consoleMode?: boolean }
  /** Seen on USB and healthy: the browser shows it after the first button press. */
  | { kind: 'wake'; name: string; maker: Maker }
  | { kind: 'lost'; name: string };

export interface UsbDevice {
  vendor: string;
  product: string;
  name: string;
  /** False when Windows reports a problem with the device (usually: no driver). */
  ok: boolean;
}
/** Devices named by the desktop app, or picked by the player in the browser's own device list. */
export const usbDevices = (): UsbDevice[] => (window as unknown as { __michiUsb?: UsbDevice[] }).__michiUsb ?? [];

const STORE = 'michi.wheels';
function remembered(): Record<string, WheelConfig> {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Record<string, WheelConfig>;
  } catch {
    return {};
  }
}
export function rememberWheel(c: WheelConfig): void {
  if (!c.deviceId) return;
  try {
    localStorage.setItem(STORE, JSON.stringify({ ...remembered(), [c.deviceId]: c }));
  } catch {
    /* storage blocked: works until the page is closed */
  }
}

/** What should happen with the devices that are plugged in now. Pure, so it can be tested. */
export function planLink(pads: { id: string }[], usb: UsbDevice[], cfg: WheelConfig, known: Record<string, WheelConfig>): { state: LinkState | null; config?: WheelConfig } {
  const found = pads.map((p) => ({ id: p.id, profile: profileFor(p.id), ...parseIds(p.id) }));
  const stuck = found.find((f) => CONSOLE_MODE[f.product] && f.vendor === '046d');
  if (stuck) return { state: { kind: 'driver', name: `Logitech ${CONSOLE_MODE[stuck.product].replace('Logitech', '')}`.trim(), maker: MAKERS['046d'], consoleMode: true } };
  const pedals = found.find((f) => f.profile?.kind === 'pedals');
  const main = found.find((f) => f.profile?.kind === 'wheel') ?? found.find((f) => !f.profile && /wheel|racing|base/i.test(f.id)) ?? found.find((f) => f.profile?.kind === 'gamepad');
  if (!main) {
    const u = usb.filter(isWheel).sort((a, b) => Number(a.ok) - Number(b.ok))[0];
    if (!u) return { state: null };
    const maker = MAKERS[u.vendor];
    const name = u.name || maker.name;
    if (u.vendor === '046d' && CONSOLE_MODE[u.product]) return { state: { kind: 'driver', name, maker, consoleMode: true } };
    return { state: u.ok ? { kind: 'wake', name, maker } : { kind: 'driver', name, maker } };
  }
  const name = main.profile ? `${main.profile.brand}${main.profile.kind === 'gamepad' ? '' : ` ${main.profile.models.split(' / ').find((m) => main.id.includes(m.split(' ')[0])) ?? ''}`}`.trim() : main.id.replace(/\s*\(.*$/, '');
  const needsSetup = (c: WheelConfig) => !c.calibrated && (!main.profile || !!main.profile.varies || !!pedals);
  if (cfg.deviceId === main.id && (cfg.pedalsId || !pedals || cfg.calibrated)) return { state: cfg.enabled ? { kind: 'ready', name } : needsSetup(cfg) ? { kind: 'setup', name } : null };
  const old = known[main.id];
  let config: WheelConfig;
  if (old && (old.pedalsId || !pedals || old.calibrated)) config = old;
  else {
    const fresh = { ...cfg, steerInvert: false, steerRange: 1, calibrated: false, pedalsId: undefined };
    config = main.profile ? configFromProfile(main.profile, main.id, fresh) : { ...fresh, deviceId: main.id, profileId: '' };
    if (pedals) config = { ...config, throttle: pedals.profile!.config.throttle!, brake: pedals.profile!.config.brake!, pedalsId: pedals.id };
    // Unknown pedal layout: not in use until the player has shown the pedals, so the car never pulls away by itself.
    config.enabled = !needsSetup(config);
  }
  return { state: { kind: config.enabled ? 'ready' : 'setup', name }, config };
}

export const useWheelLink = create<{ state: LinkState | null; hidden: boolean; hide(): void }>((set) => ({ state: null, hidden: true, hide: () => set({ hidden: true }) }));

/** Watch for devices (call once per page that drives). `onLost` runs when the wheel in use is unplugged. */
export function watchWheels(onLost: () => void): () => void {
  let last = '';
  let used = '';
  let stored: WheelConfig | null = null;
  const check = () => {
    const s = useSettings.getState();
    const pads = connectedPads();
    if (s.wheel.enabled && s.wheel !== stored) rememberWheel((stored = s.wheel));
    const { state, config } = planLink(pads, usbDevices(), s.wheel, remembered());
    if (config) s.setWheel(config);
    const inUse = useSettings.getState().wheel;
    const here = inUse.enabled && pads.some((p) => p.id === inUse.deviceId);
    if (here) used = inUse.deviceId;
    let next = state;
    if (!here && used && !state) {
      next = { kind: 'lost', name: used.replace(/\s*\(.*$/, '') };
      if (!last.includes('"lost"')) onLost();
    }
    const key = JSON.stringify(next);
    if (key === last) return;
    last = key;
    useWheelLink.setState({ state: next, hidden: false });
    if (next?.kind === 'ready') setTimeout(() => useWheelLink.getState().state === next && useWheelLink.setState({ hidden: true }), 6000);
  };
  check();
  const timer = setInterval(check, 1000);
  window.addEventListener('gamepadconnected', check);
  window.addEventListener('gamepaddisconnected', check);
  return () => {
    clearInterval(timer);
    window.removeEventListener('gamepadconnected', check);
    window.removeEventListener('gamepaddisconnected', check);
  };
}

/** Chrome and Edge can list USB controllers directly, also ones without a working driver. Null: not supported here. */
export function canSearchUsb(): boolean {
  return typeof navigator !== 'undefined' && 'hid' in navigator;
}
export async function searchUsb(): Promise<void> {
  const hid = (navigator as unknown as { hid: { requestDevice(o: { filters: { vendorId: number; productId?: number }[] }): Promise<{ vendorId: number; productId: number; productName: string }[]> } }).hid;
  const picked = await hid.requestDevice({ filters: Object.keys(MAKERS).flatMap((v): { vendorId: number; productId?: number }[] => (v === '046d' ? LOGITECH_WHEELS.map((p) => ({ vendorId: 0x046d, productId: parseInt(p, 16) })) : [{ vendorId: parseInt(v, 16) }])) });
  const hex = (n: number) => n.toString(16).padStart(4, '0');
  if (picked.length) (window as unknown as { __michiUsb: UsbDevice[] }).__michiUsb = picked.map((d) => ({ vendor: hex(d.vendorId), product: hex(d.productId), name: d.productName, ok: true }));
}
