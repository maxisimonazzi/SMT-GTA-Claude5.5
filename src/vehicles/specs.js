// Especificaciones de vehículos (valores arcade ajustados para manejo divertido pero creíble).
// engine: aceleración máx. (m/s²) a baja velocidad; vmax en m/s; grip en g; brake en m/s².
export const SPECS = {
  sedan: { label: 'Sedán', mass: 1250, len: 4.45, wid: 1.76, hgt: 1.45, wb: 2.62, engine: 7.2, vmax: 47, brake: 11.5, grip: 1.05, steer: 0.62, drag: 0.36, circles: 3 },
  hatch: { label: 'Hatchback', mass: 1050, len: 3.95, wid: 1.72, hgt: 1.48, wb: 2.48, engine: 7.6, vmax: 44, brake: 11.5, grip: 1.08, steer: 0.64, drag: 0.36, circles: 3 },
  pickup: { label: 'Camioneta', mass: 1950, len: 5.3, wid: 1.86, hgt: 1.82, wb: 3.08, engine: 6.4, vmax: 45, brake: 10.5, grip: 0.98, steer: 0.58, drag: 0.42, circles: 3 },
  suv: { label: 'SUV', mass: 1700, len: 4.5, wid: 1.82, hgt: 1.7, wb: 2.68, engine: 6.9, vmax: 46, brake: 11, grip: 1.0, steer: 0.6, drag: 0.4, circles: 3 },
  taxi: { label: 'Taxi', mass: 1250, len: 4.45, wid: 1.76, hgt: 1.45, wb: 2.62, engine: 7.0, vmax: 46, brake: 11.5, grip: 1.05, steer: 0.62, drag: 0.36, circles: 3 },
  van: { label: 'Utilitario', mass: 1320, len: 4.3, wid: 1.83, hgt: 1.83, wb: 2.75, engine: 6.4, vmax: 42, brake: 10.5, grip: 0.98, steer: 0.6, drag: 0.44, circles: 3 },
  truck: { label: 'Camión de reparto', mass: 5600, len: 6.8, wid: 2.3, hgt: 3.3, wb: 4.85, engine: 3.4, vmax: 29, brake: 8, grip: 0.85, steer: 0.6, drag: 0.62, circles: 4 },
  classic: { label: 'Sedán clásico', mass: 1080, len: 4.4, wid: 1.66, hgt: 1.42, wb: 2.44, engine: 5.6, vmax: 40, brake: 9.5, grip: 0.95, steer: 0.6, drag: 0.42, circles: 3 },
  police: { label: 'Patrullero (Hilux)', mass: 2000, len: 5.3, wid: 1.86, hgt: 1.82, wb: 3.08, engine: 8.4, vmax: 50, brake: 12, grip: 1.1, steer: 0.6, drag: 0.4, circles: 3 },
  bus: { label: 'Colectivo', mass: 11500, len: 11.6, wid: 2.55, hgt: 3.1, wb: 5.9, engine: 2.6, vmax: 24, brake: 7, grip: 0.85, steer: 0.62, drag: 0.6, circles: 5 },
  moto: { label: 'Moto', mass: 190, len: 2.0, wid: 0.75, hgt: 1.15, wb: 1.3, engine: 8.8, vmax: 38, brake: 10, grip: 1.12, steer: 0.55, drag: 0.4, circles: 2, bike: true },
};

// Colores de autos particulares habituales en Argentina (blanco, gris plata, gris oscuro, negro, rojo, azul…)
export const CAR_COLORS = ['#e9e9e6', '#e9e9e6', '#e3e4e2', '#b9bcbe', '#b3b6b8', '#8a8e91', '#5c6064', '#2c2f33', '#1c1d20', '#8c1c1c', '#a52a24', '#1f3f78', '#2a4a8a', '#6b1f2d', '#c7c2b3', '#3d4f3a', '#7a7064'];

// Autos viejos (70/80) que todavía circulan: colores de época
export const CLASSIC_COLORS = ['#d8cfb8', '#8fb3c9', '#efeee6', '#6e2b22', '#3f5a3a', '#c8b27a', '#7d8a8f', '#b5541f'];
