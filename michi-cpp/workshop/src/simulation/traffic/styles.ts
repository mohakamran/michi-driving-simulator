import type { HeavyStyle } from '../vehicles/heavyVehicles';

export type CarStyle = 'hatch' | 'kei' | 'sedan' | 'taxi' | 'minivan' | 'suv' | 'wagon' | 'kei_truck' | 'kei_van' | 'liftback' | 'sports' | TwoWheelStyle | HeavyStyle;
/** AI two-wheelers: ride near the kerb in the left lane. */
export type TwoWheelStyle = 'bicycle' | 'scooter' | 'motorcycle' | 'sport' | 'cruiser';
export const isTwoWheel = (s: CarStyle): s is TwoWheelStyle => s === 'bicycle' || s === 'scooter' || s === 'motorcycle' || s === 'sport' || s === 'cruiser';

export const CAR_STYLE_DIMS: Record<CarStyle, { length: number; width: number }> = {
  hatch: { length: 3.99, width: 1.695 },
  kei: { length: 3.395, width: 1.475 },
  sedan: { length: 4.6, width: 1.75 },
  taxi: { length: 4.6, width: 1.75 },
  minivan: { length: 4.69, width: 1.695 },
  suv: { length: 4.6, width: 1.855 },
  wagon: { length: 4.65, width: 1.75 },
  kei_truck: { length: 3.395, width: 1.475 },
  kei_van: { length: 3.395, width: 1.475 },
  liftback: { length: 4.54, width: 1.76 },
  sports: { length: 4.3, width: 1.78 },
  bicycle: { length: 1.8, width: 0.6 },
  scooter: { length: 1.75, width: 0.68 },
  motorcycle: { length: 2.05, width: 0.8 },
  sport: { length: 2.1, width: 0.75 },
  cruiser: { length: 2.45, width: 0.95 },
  bus: { length: 9, width: 2.3 },
  minibus: { length: 7, width: 2 },
  truck: { length: 6.25, width: 1.9 },
  ambulance: { length: 5.65, width: 1.9 },
};
