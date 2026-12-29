import * as THREE from 'three';
import type { CarBodyStyle } from './carModel';

/**
 * Cabin look per body style, modelled on typical Japanese cars of each class:
 * kei cars and minivans have a centre-mounted meter on top of the dash and a
 * dash-mounted shifter; sedans use wood trim; the sports coupé is black with
 * red stitching; the kei truck has bare plastic, one dial and a radio.
 */
export type ClusterStyle = 'twin' | 'sport' | 'center' | 'digital' | 'basic';

export interface CockpitTheme {
  upper: string;
  soft: string;
  trim: string;
  trimMetal: number;
  fabric: string;
  headliner: string;
  stitch: string;
  leather: string;
  cluster: ClusterStyle;
  /** Meter on top of the dash centre instead of behind the wheel. */
  centerMeter: boolean;
  /** Selector lever on the lower dash (walk-through cabin) instead of the console. */
  dashShift: boolean;
  /** Touch-screen navigation (false: simple radio). */
  screen: boolean;
  /** Needle / highlight colour on the cluster. */
  accent: string;
  /** Grain texture on large surfaces (false: hard plastic). */
  grain: boolean;
}

const BASE: CockpitTheme = {
  upper: '#3a3c40',
  soft: '#8c877e',
  trim: '#4a4d52',
  trimMetal: 0.3,
  fabric: '#7d7b76',
  headliner: '#b9b5ad',
  stitch: '#b8b2a6',
  leather: '#34363b',
  cluster: 'twin',
  centerMeter: false,
  dashShift: false,
  screen: true,
  accent: '#ff5a2a',
  grain: true,
};

export const COCKPIT_THEMES: Record<CarBodyStyle, CockpitTheme> = {
  hatch: BASE,
  kei: { ...BASE, upper: '#55524c', soft: '#cfc7b8', trim: '#a39d92', trimMetal: 0.1, fabric: '#968d7f', headliner: '#d6d0c4', cluster: 'center', centerMeter: true, dashShift: true, accent: '#6fd0ff' },
  minivan: { ...BASE, upper: '#2f2e2c', soft: '#b5a891', trim: '#6b4a2e', trimMetal: 0, fabric: '#8a8274', headliner: '#cfc8bb', cluster: 'center', centerMeter: true, dashShift: true, accent: '#7fe0c0' },
  sedan: { ...BASE, upper: '#2b2a28', soft: '#8a7f70', trim: '#5a3a22', trimMetal: 0, leather: '#2a2622', fabric: '#6f675c', accent: '#ffffff' },
  taxi: { ...BASE, upper: '#2b2a28', soft: '#6e6e6c', trim: '#46484c', fabric: '#3f4a5c', headliner: '#c9c6bd', cluster: 'basic', accent: '#ffb02e' },
  sports: { ...BASE, upper: '#18191b', soft: '#232427', trim: '#2b2d31', trimMetal: 0.5, fabric: '#1d1e20', headliner: '#2a2b2e', stitch: '#d0302a', leather: '#1b1b1d', cluster: 'sport', accent: '#ff3b2f' },
  suv: { ...BASE, upper: '#2a2c2f', soft: '#4b4f55', trim: '#8d939a', trimMetal: 0.8, fabric: '#3c3f44', cluster: 'digital', accent: '#4fb3ff' },
  wagon: { ...BASE, upper: '#232427', soft: '#3a3c40', trim: '#0e0f10', trimMetal: 0.2, fabric: '#55575c', cluster: 'digital', accent: '#ff8a3d' },
  kei_van: { ...BASE, upper: '#5d5f61', soft: '#8b8d8f', trim: '#4e5052', trimMetal: 0, fabric: '#55585c', headliner: '#b8b9ba', leather: '#3a3b3d', cluster: 'center', centerMeter: true, dashShift: true, screen: false, grain: false, accent: '#9fd3ff' },
  liftback: { ...BASE, upper: '#2c2e31', soft: '#d9dbdc', trim: '#e8e9ea', trimMetal: 0.15, fabric: '#4a4e55', headliner: '#c6c3bc', cluster: 'center', centerMeter: true, accent: '#58c8ff' },
  kei_truck: { ...BASE, upper: '#6e6f70', soft: '#7d7e7f', trim: '#5a5b5d', trimMetal: 0, fabric: '#4a4c50', headliner: '#9c9d9e', leather: '#3a3b3d', cluster: 'basic', screen: false, grain: false, accent: '#ff7a1a' },
};

export function cockpitMaterials(t: CockpitTheme, grain: THREE.Texture) {
  const g = t.grain ? { map: grain, bumpMap: grain, bumpScale: 0.6 } : {};
  return {
    UPPER: new THREE.MeshStandardMaterial({ color: t.upper, roughness: t.grain ? 0.88 : 0.7, ...g }),
    SOFT: new THREE.MeshStandardMaterial({ color: t.soft, roughness: 0.9, ...g }),
    STITCH: new THREE.MeshStandardMaterial({ color: t.stitch, roughness: 0.8 }),
    TRIM: new THREE.MeshStandardMaterial({ color: t.trim, roughness: t.trimMetal > 0.5 ? 0.3 : 0.45, metalness: t.trimMetal }),
    LEATHER: new THREE.MeshStandardMaterial({ color: t.leather, roughness: 0.55 }),
    FABRIC: new THREE.MeshStandardMaterial({ color: t.fabric, roughness: 1 }),
    HEADLINER: new THREE.MeshStandardMaterial({ color: t.headliner, roughness: 1, side: THREE.DoubleSide }),
  };
}
