// Comercios e instituciones con nombre real que el jugador usa como referencia (carteles sobre la fachada).
// Posiciones en coordenadas locales (x este, z sur, metros desde el centro de la Plaza Independencia), a partir de
// direcciones verificadas (sitios oficiales, La Gaceta, Wikipedia) y de OpenStreetMap (© OpenStreetMap contributors).
// `face` = dirección hacia donde mira el frente; `top` = cartel en lo alto. Sin logotipos: sólo el nombre, en letras
// genéricas; donde hay una descripción del cartel real (hospitales) se imitan sus colores, si no, colores neutros.
const dir = (deg) => [Math.sin(deg * Math.PI / 180), -Math.cos(deg * Math.PI / 180)]; // rumbo (0 = norte, 90 = este) → (x, z)

export const NAMED_PLACES = [
  // frente oeste de la plaza, sobre 25 de Mayo (al sur de la Casa Padilla)
  { name: 'BLUE BELL', x: -81.5, z: 10.0, style: 'generico', face: dir(90) },   // heladería, 25 de Mayo 26 (desde 1966)
  { name: 'LA PIZZADA', x: -84.4, z: 25.4, style: 'pizza', face: dir(90) },     // pizzería, 25 de Mayo 22
  // hoteles con nombre en OSM
  { name: 'HOTEL DEL SOL', x: 87, z: 29, style: 'hotel', face: dir(270) },
  { name: 'SWISS HOTEL METROPOL', x: -113, z: 61, style: 'hotel' },
];

// Hospitales, sanatorios y clínicas principales: fachada/acceso según dirección oficial; reemplazan al punto de OSM del mismo lugar.
// match = expresión que identifica el punto de OSM que se reemplaza.
export const HEALTH_PLACES = [
  { match: /Padilla/, name: 'HOSPITAL ANGEL C. PADILLA', x: -1197.0, z: 641.3, face: dir(279), style: 'fascia', big: true },
  { match: /Niño Jes|Nino Jes/, name: 'HOSPITAL DEL NIÑO JESÚS', x: -723.2, z: 1114.6, face: dir(11.5), style: 'fascia', big: true },
  { match: /Santill/, name: 'HOSPITAL CENTRO DE SALUD|ZENÓN J. SANTILLÁN', x: 870.2, z: -925.5, face: dir(101), style: 'piedra', big: true },
  { match: /9 de Julio/, name: 'SANATORIO 9 DE JULIO', x: -18.9, z: -554.0, face: dir(10), style: 'verde', big: true },
  { match: /Modelo/, name: 'SANATORIO MODELO', x: 99.3, z: -776.2, face: dir(282), style: 'fascia', big: true },
  { match: /Parque/, name: 'SANATORIO PARQUE', x: 648.7, z: -569.5, face: dir(11), style: 'salud', big: true },
  { match: /Mayo/, name: 'CLÍNICA MAYO', x: -176.8, z: 431.2, face: dir(102), style: 'salud' },
  { match: /Paquini|Pasquini/, name: 'SANATORIO PASQUINI', x: 381.4, z: 52.0, face: dir(281), style: 'relieve', top: true },
  { match: /CPC|Cardiolog.a - CPC/, name: 'CPC', x: 371.5, z: -695.5, face: dir(102), style: 'fascia' },
  { match: /Maternidad/, name: 'INSTITUTO DE MATERNIDAD Y GINECOLOGÍA|NTRA. SRA. DE LAS MERCEDES', x: -1681.8, z: -366.0, face: dir(179), style: 'azul', big: true },
];
