import type { VehicleKind } from './params';
import { buildBikeModel } from './bikeModel';
import { buildCarModel, type CarModel } from './carModel';
import type { VehicleModel } from './catalog';

/** Kind of a catalogue vehicle ('car' unless it is a two-wheeler). */
export const kindOf = (m: VehicleModel) => m.params.kind ?? 'car';
export const isTwoWheeler = (m: VehicleModel) => kindOf(m) !== 'car';

/** The 3-D model of a catalogue vehicle: a car body, or a bike with its rider. */
export function buildVehicleModel(m: VehicleModel, color: string, opts: { lights: boolean }): CarModel {
  const k = kindOf(m);
  if (k !== 'car') return buildBikeModel(m.params.bikeModel ?? k, color, { lights: opts.lights, pedalling: true, helmet: k === 'bicycle' ? '#eef1f4' : undefined, real: m.real });
  return buildCarModel(m.params, color, { lights: opts.lights, style: m.body });
}

/** What to call the participant's vehicle in messages ("your bicycle is damaged", not "car"). */
export function vehicleNoun(kind: VehicleKind | undefined): { en: string; ja: string } {
  switch (kind) {
    case 'bicycle':
      return { en: 'bicycle', ja: '自転車' };
    case 'scooter':
      return { en: 'scooter', ja: '原付' };
    case 'motorcycle':
      return { en: 'motorbike', ja: 'バイク' };
    default:
      return { en: 'car', ja: '車' };
  }
}
