import type {TransitMode} from '../types';

export interface FareRatePreset {
  id: string;
  mode: TransitMode;
  jurisdiction: string;
  label: string;
  description: string;
  defaultFare: number;
  unregisteredMultiplier?: number;
}

export const AMBA_FARE_UPDATED_LABEL = 'Referencia AMBA 2026 (editable)';

/**
 * Tarifas base de referencia con SUBE registrada en AMBA.
 * Cada valor puede editarse desde la app y queda guardado en localStorage.
 */
export const DEFAULT_FARE_PRESETS: FareRatePreset[] = [
  // Colectivos Nación (líneas que cruzan CABA <-> GBA)
  {id: 'bus_nac_0_3', mode: 'bus', jurisdiction: 'Nación (AMBA)', label: '0 a 3 km', description: 'Líneas interurbanas CABA/GBA', defaultFare: 742.81, unregisteredMultiplier: 2},
  {id: 'bus_nac_3_6', mode: 'bus', jurisdiction: 'Nación (AMBA)', label: '3 a 6 km', description: 'Líneas interurbanas CABA/GBA', defaultFare: 861.66, unregisteredMultiplier: 2},
  {id: 'bus_nac_6_12', mode: 'bus', jurisdiction: 'Nación (AMBA)', label: '6 a 12 km', description: 'Líneas interurbanas CABA/GBA', defaultFare: 1002.8, unregisteredMultiplier: 2},
  {id: 'bus_nac_12_27', mode: 'bus', jurisdiction: 'Nación (AMBA)', label: '12 a 27 km', description: 'Líneas interurbanas CABA/GBA', defaultFare: 1151.36, unregisteredMultiplier: 2},
  {id: 'bus_nac_27_plus', mode: 'bus', jurisdiction: 'Nación (AMBA)', label: 'Más de 27 km', description: 'Líneas interurbanas CABA/GBA', defaultFare: 1337.06, unregisteredMultiplier: 2},

  // Colectivos CABA (recorrido íntegro dentro de Ciudad)
  {id: 'bus_caba_0_3', mode: 'bus', jurisdiction: 'CABA', label: '0 a 3 km', description: 'Líneas 100% porteñas', defaultFare: 1031.71, unregisteredMultiplier: 2},
  {id: 'bus_caba_3_6', mode: 'bus', jurisdiction: 'CABA', label: '3 a 6 km', description: 'Líneas 100% porteñas', defaultFare: 1146.4, unregisteredMultiplier: 2},
  {id: 'bus_caba_6_12', mode: 'bus', jurisdiction: 'CABA', label: '6 a 12 km', description: 'Líneas 100% porteñas', defaultFare: 1234.7, unregisteredMultiplier: 2},
  {id: 'bus_caba_12_27', mode: 'bus', jurisdiction: 'CABA', label: '12 a 27 km', description: 'Líneas 100% porteñas', defaultFare: 1323.08, unregisteredMultiplier: 2},

  // Colectivos Provincia de Buenos Aires (mínimo de referencia)
  {id: 'bus_pba_min', mode: 'bus', jurisdiction: 'Provincia (GBA)', label: 'Boleto mínimo', description: 'Líneas provinciales y municipales', defaultFare: 1406.47, unregisteredMultiplier: 2},

  // Trenes Metropolitanos (Sarmiento, Roca, Mitre, San Martín, Belgrano Sur/Norte, Urquiza)
  {id: 'train_sec_1', mode: 'train', jurisdiction: 'Trenes AMBA', label: '1.ª sección (hasta 12 km)', description: 'Roca, Sarmiento, Mitre, San Martín, etc.', defaultFare: 450, unregisteredMultiplier: 2},
  {id: 'train_sec_2', mode: 'train', jurisdiction: 'Trenes AMBA', label: '2.ª sección (12 a 24 km)', description: 'Roca, Sarmiento, Mitre, San Martín, etc.', defaultFare: 640, unregisteredMultiplier: 2},
  {id: 'train_sec_3', mode: 'train', jurisdiction: 'Trenes AMBA', label: '3.ª sección (+24 km)', description: 'Roca, Sarmiento, Mitre, San Martín, etc.', defaultFare: 790, unregisteredMultiplier: 2},
  {id: 'train_cash', mode: 'train', jurisdiction: 'Trenes AMBA', label: 'Efectivo / tarifa plana', description: 'Sin SUBE en boletería', defaultFare: 1600, unregisteredMultiplier: 1},

  // Subte (referencia editable; varía por tramos mensuales)
  {id: 'subte_base', mode: 'subte', jurisdiction: 'Subte CABA', label: 'Viaje 1 a 20 (editable)', description: 'Ajustá según tarifa vigente de SBASE', defaultFare: 1200, unregisteredMultiplier: 1.6},
];

export const SUBE_FACTS = {
  negativeBalance: 2000,
  socialDiscountFactor: 0.45, // 55% OFF Tarifa Social
  redSubeSecondLegFactor: 0.5, // 50% OFF 2° tramo dentro de 2 hs
  redSubeThirdLegFactor: 0.25, // 75% OFF 3° tramo dentro de 2 hs
};

export interface OfficialTransitTool {
  id: string;
  name: string;
  subtitle: string;
  url: string;
  category: 'live' | 'map' | 'fares';
}

export const OFFICIAL_TRANSIT_TOOLS: OfficialTransitTool[] = [
  {
    id: 'cuando_subo',
    name: 'Cuándo SUBO',
    subtitle: 'Arribos de colectivos en vivo',
    url: 'https://www.argentina.gob.ar/sube/cuando-subo',
    category: 'live',
  },
  {
    id: 'gmaps_nearby_transit',
    name: 'Google Maps',
    subtitle: 'Paradas cercanas y llegadas',
    url: 'https://www.google.com/maps/search/?api=1&query=estacion+tren+o+parada+colectivo+cerca',
    category: 'map',
  },
  {
    id: 'trenes_arg',
    name: 'Trenes en Vivo',
    subtitle: 'Estado y horarios de ramales',
    url: 'https://www.argentina.gob.ar/transporte/trenes-argentinos',
    category: 'live',
  },
  {
    id: 'ba_como_llego',
    name: 'BA Cómo Llego',
    subtitle: 'Combinaciones en AMBA',
    url: 'https://mapa.buenosaires.gob.ar/comollego/',
    category: 'map',
  },
];

export const OFFICIAL_SUBE_FARES_URL =
  'https://www.argentina.gob.ar/redsube/tarifas-de-transporte-publico-amba';

export const AMBA_TRAIN_LINES = [
  {name: 'Sarmiento', corridor: 'Once — Moreno', quickUrl: 'https://www.google.com/maps/search/?api=1&query=Tren+Sarmiento+horarios'},
  {name: 'Roca', corridor: 'Constitución — Ezeiza / La Plata / Korn', quickUrl: 'https://www.google.com/maps/search/?api=1&query=Tren+Roca+horarios'},
  {name: 'Mitre', corridor: 'Retiro — Tigre / Suárez / B. Mitre', quickUrl: 'https://www.google.com/maps/search/?api=1&query=Tren+Mitre+horarios'},
  {name: 'San Martín', corridor: 'Retiro — Cabred', quickUrl: 'https://www.google.com/maps/search/?api=1&query=Tren+San+Martin+horarios'},
  {name: 'Belgrano Sur', corridor: 'Dr. Sáenz — G. Catán / Marinos', quickUrl: 'https://www.google.com/maps/search/?api=1&query=Tren+Belgrano+Sur+horarios'},
  {name: 'Belgrano Norte', corridor: 'Retiro — Villa Rosa', quickUrl: 'https://www.google.com/maps/search/?api=1&query=Tren+Belgrano+Norte+horarios'},
  {name: 'Urquiza', corridor: 'F. Lacroze — Gral. Lemos', quickUrl: 'https://www.google.com/maps/search/?api=1&query=Tren+Urquiza+horarios'},
];

export function resolveFarePrice(preset: FareRatePreset, overrides?: Record<string, number>): number {
  const custom = overrides?.[preset.id];
  return typeof custom === 'number' && Number.isFinite(custom) && custom >= 0 ? custom : preset.defaultFare;
}
