# SMT — Ciudad Abierta

Juego de mundo abierto estilo GTA ambientado en el centro de **San Miguel de Tucumán**, hecho para jugarse en el navegador. No hay que instalar nada. La ciudad se arma con datos cartográficos reales. Los gráficos combinan fotos con licencia libre y texturas generadas por código, y el sonido es sintetizado.

## Cómo jugar

1. Abrí **`index.html`** con doble clic. Funciona en Chrome, Edge o Firefox actualizados y necesita WebGL2.
2. Si tu navegador bloquea archivos locales, levantá un servidor en la carpeta y abrí `http://localhost:5173`. Con Node.js es `npm run serve`; con Python, `python -m http.server 5173`.

La primera carga tarda unos segundos: se arma la ciudad completa en memoria.

## Novedades de esta versión (iteración 5)

- **Choques más realistas:**
  - Los árboles se rompen solo a más de 45 km/h. Los grandes (tipas, palos borrachos y ficus) aguantan hasta 65 km/h.
  - Las columnas de alumbrado y los postes de semáforo caen a más de 85 km/h.
  - A menos velocidad, el auto rebota en lugar de quedar frenado en seco.
- **Árboles fantasma eliminados:** con densidad de árboles menor al 100%, los árboles que no se dibujaban seguían teniendo colisión y frenaban el auto en lugares vacíos. Ya no.
- **Semáforos:** ningún poste queda en la calzada. Cada uno va a la vereda o al cantero central más cercano.
- **Alrededor de la Plaza Independencia:**
  - **Secretaría de Hacienda** (ex Banco de la Provincia, 1928), en su esquina real: la sureste de San Martín y Laprida. Tiene foto real en el frente de Laprida y en el pabellón de la ochava, con la puerta, el reloj, el frontón y el escudo. Antes estaba por error en la esquina de enfrente.
  - En esa esquina de enfrente ahora está el **Edificio La Continental** (1939, planta baja y 7 pisos).
  - **Casa Nougués** (Ente Tucumán Turismo, 24 de Septiembre 484), con foto real.
  - **Ex Gran Hotel Corona:** torre de 10 pisos en la esquina de 24 de Septiembre y 9 de Julio, pegada a la Casa Nougués.
  - Carteles de **Blue Bell** (heladería de 25 de Mayo 26) y **La Pizzada** (25 de Mayo 22).
  - El Jockey Club y la Caja Popular ya estaban, con foto, sobre San Martín.
- **Hospitales y clínicas:**
  - Los establecimientos de salud del mapa tienen cartel con su nombre real.
  - Los principales (Padilla, Niño Jesús, Centro de Salud Zenón Santillán, Sanatorio 9 de Julio, Modelo, Parque, Clínica Mayo, Pasquini, CPC y Maternidad) llevan el cartel en su frente verificado, con los colores descritos del cartel real.
  - Varios tienen su altura verificada: el Sanatorio 9 de Julio (Torre San Juan) tiene 10 pisos y el CPC, 6.
- **Fachadas con fotos reales en toda la ciudad:** los edificios comunes ya no usan ventanas dibujadas por código. Usan 32 módulos fotográficos, cada uno de un vano por un piso, rectificados de fotos reales con licencia libre: casas italianizantes con puertas de madera y rejas, locales con persiana metálica y vidriera, balcones con toldos, splits, torres de departamentos, ladrillo visto, muro cortina y fachadas académicas. Hay 8 estilos, con 2 variantes de planta baja y 2 de piso alto cada uno. Las paredes de revoque se siguen tiñendo de colores distintos en cada edificio.
- **Frentes y fondos:** los locales con vidriera y cartel solo dan a la calle. Los muros hacia patios y fondos de manzana se ven como vivienda común.

## Novedades de la iteración 4

- **Fachadas con fotos reales:** 14 edificios de referencia tienen fotos de Wikimedia Commons rectificadas en perspectiva: Casa de Gobierno, Catedral, San Francisco, Casa Histórica, Teatro San Martín, Jockey Club, ex Hotel Plaza, Caja Popular, Federación Económica, Casa Padilla, La Merced, Teatro Mercedes Sosa, Estación Mitre y Museo Timoteo Navarro. Cada foto va sobre la línea municipal y el remate (cúpulas, torres, frontones, mansardas) está recortado contra el cielo. Los laterales llevan un paño de la misma foto y en 3D quedan solo las cúpulas que asoman por detrás.
- **Error corregido:** en varios hitos la fachada principal se dibujaba sobre un lateral en lugar del frente.
- **Edificios de San Martín frente a la plaza:** sus anchos ahora salen de la proporción de sus fotos.
- **Textura real de revoque y hormigón** (Poly Haven, CC0) como grano de detalle en fachadas genéricas y medianeras.

## Novedades de la iteración 3

- **Plazas rehechas** con su trazado, solados, canteros con cordón, bancos, faroles y arbolado denso:
  - **Independencia:** la Libertad de Lola Mora mira al oeste, hacia la Casa de Gobierno, dentro de un cuadrado de bolardos con cadenas. Tiene la Fuente de los Leones al sur y el mástil del lado de 25 de Mayo. Hay naranjos en el perímetro y lapachos sobre 24 de Septiembre.
  - **San Martín:** ecuestre con el caballo encabritado, pedestal blanco, senderos radiales y 3 fuentes chicas.
  - **Alberdi:** grupo de mármol de Lola Mora bajo su cubierta poligonal.
  - **Belgrano:** Pirámide de 1818 con reja, y estatua de Belgrano con cortina de agua.
  - **Hipólito Yrigoyen:** explanada de Tribunales y estatua de mármol.
  - **Los Decididos de Tucumán (ex Rivadavia):** juegos, calesita, túnel de agua y monumento.
  - **Urquiza:** laguna, juegos, calesita, gomero, Urquiza, Borges y Gardel.
  - Las plazas chicas sin datos tienen un trazado genérico.
- **Edificios de referencia nuevos:** Jockey Club, Federación Económica, ex Hotel Plaza, Caja Popular y ex Banco Provincia (sobre San Martín, frente a la plaza), Casa Padilla, Museo Timoteo Navarro, Palacio de Correos, Palacio de Tribunales y Colegio Nacional.
- **Fachadas:** las medianeras son ciegas, como en la ciudad real. Los locales tienen carteles genéricos ("FARMACIA", "ROTISERÍA"...) y las torres de departamentos tienen balcones 3D hacia la calle.
- **Manejo y autos:**
  - El auto dobla más rápido (asistencia arcade para el jugador).
  - Los choques abollan la zona golpeada y rompen ópticas y patentes.
  - Hay dos vehículos nuevos: un utilitario de caja cerrada y un camión de reparto.
- **Peatones y objetos:** los peatones casi no esquivan tu auto (algunos se paralizan), así que se los puede atropellar. Los árboles y las columnas de alumbrado se derriban al chocarlos.

## Novedades de la iteración 2

- **Edificios emblemáticos rehechos** a partir de fotos: Casa de Gobierno, Catedral, San Francisco, Casa Histórica, Teatro San Martín, La Merced, Santo Domingo, Teatro Mercedes Sosa (ex Cine Plaza), Estación Mitre, ex Legislatura y Mercado del Norte. Tienen fachadas pintadas por código con relieve y piezas 3D (columnas, frontones, cúpulas, balaustradas, campanarios). Los lotes estimados que tapaban sus frentes se despejaron.
- **Texturas:** fachadas genéricas nuevas con relieve (normal maps), veredas "de a pedazos" (baldosa de 9 panes gris y beige, vainillas, granito lavado), tanques de agua en las azoteas, medianeras, follaje con textura en los árboles y variación en el césped.
- **Autos nuevos:** carrocerías redondeadas con pasarruedas, vidrios con reflejo del cielo, burletes, parantes, ópticas envolventes, parrillas, espejos, llantas de 5 rayos y **patentes** (formato Mercosur y formato 1995). Se sumó un **sedán clásico** de los 70/80. Colectivo y moto rehechos.
- **Personas nuevas:** cuerpo articulado con codos y rodillas, cuerpos masculino y femenino, cinco peinados, gorra o casco, mangas cortas o largas, pantalón, short o pollera, y algunos chicos con guardapolvo blanco. Caminan y corren con un ciclo de paso más natural. Los pasajeros del taxi levantan la mano.

## Controles

| A pie | |
|---|---|
| W A S D / flechas | Moverse |
| Mouse | Mirar (clic en la pantalla para capturar el mouse) |
| Shift | Correr |
| Espacio | Saltar |
| F / Enter | Subir a un vehículo. Si tiene conductor, se lo robás. |

| Manejando | |
|---|---|
| W / S | Acelerar / frenar y marcha atrás |
| A / D | Doblar |
| Espacio | Freno de mano (derrapes) |
| H | Bocina |
| C | Cambiar cámara (cerca / lejos / capó) |
| B | Mirar hacia atrás |
| R | Reubicar el vehículo si quedó trabado |
| F | Bajarse |

| General | |
|---|---|
| M | Mapa completo. Clic marca un destino en el GPS. |
| N | Iniciar la misión del marcador donde estás, o cancelar la misión en curso |
| Esc / P | Pausa, opciones y misiones |

También se puede jugar con joystick (mapeo estándar de Xbox): gatillos para acelerar y frenar, stick izquierdo para la dirección, stick derecho para la cámara, Y para subir o bajar y Start para pausa.

## Misiones

Los marcadores de colores en el mapa y en el minimapa indican dónde empieza cada misión. También se pueden lanzar desde **Pausa → Misiones**.

1. **Taxi tucumano** (Plaza Independencia, frente a la Catedral). Cinco viajes con un taxi pintado como los de Tucumán: blanco, con franja a cuadros amarilla y negra y cartel amarillo en el techo. Los pasajeros esperan en lugares reales como la Casa Histórica, la Terminal, el Mercado del Norte, plazas, teatros y hospitales. El tiempo de cada viaje sale de la ruta real, respetando las manos de las calles. Durante la misión hay más tránsito (hora pico). Si llegás tarde cobrás menos; si dos pasajeros se bajan enojados, perdés.
2. **Día de furia** (Peatonal Muñecas). Tenés dos minutos con una camioneta para atropellar peatones y sumar puntos. Los atropellos seguidos arman combos y la velocidad da bonus. Hay medalla de bronce (1.500), plata (3.000) y oro (5.000). Cada atropello sube el nivel de búsqueda policial.
3. **Empanadas al toque** (Mercado del Norte). Reparto en moto: retirás el pedido y lo entregás en esquinas reales del centro (por ejemplo "Laprida y San Lorenzo"). Las empanadas se enfrían con el tiempo y los golpes arruinan el pedido. Si te caés de la moto, se pierde.
4. **Picada por las avenidas** (Av. Sarmiento, frente a Plaza Urquiza). Carrera contra tres rivales por Sarmiento, Avellaneda y Sáenz Peña hasta la Av. Roca, con el tránsito circulando. Hay que llegar primero.

**Policía:** atropellar gente, robar autos o chocar patrulleros sube las estrellas. Los patrulleros son camionetas Hilux con la librea 2024 de la Policía de Tucumán: blancas, con banda verde lima, capó azul y balizas azules. Te persiguen y, si te frenan rodeado, te detienen. Para perderlos, alejate de su vista.

## Opciones

Desde **Opciones** podés cambiar:

- **Hora del día:** Día, Atardecer o Noche. Al atardecer el sol se pone por el oeste, detrás de la Sierra de San Javier. De noche se encienden los faroles, las ventanas y los faros.
- **Calidad:** Bajo, Medio, Alto o Ultra. **Bajo** es para compus lentas.
- **Resolución interna** (de 640×360 a 4K) o **escala de render**, distancia de dibujo, sombras, antialiasing, densidad de árboles, tránsito y peatones.
- Sensibilidad del mouse, invertir eje Y, volumen y mostrar FPS.

Las opciones se guardan en el navegador. Las que dicen "requiere reiniciar" se aplican con el botón **Aplicar y reiniciar**.

## Qué es real y qué es aproximado

**Real (datos abiertos):**

- La **trama de calles**, sus nombres, los **sentidos de circulación** y la cantidad de carriles cuando está cargada, de OpenStreetMap. El tránsito y el GPS respetan esas manos.
- Los **semáforos**: 411 nodos semaforizados de OSM, agrupados en 287 controladores.
- Las peatonales y semipeatonales, plazas, parques, el lago y los senderos del Parque 9 de Julio, el hipódromo, las vías del tren y las playas de estacionamiento.
- Las **huellas de edificios**: Microsoft Global ML Building Footprints más los edificios de OSM, que traen nombre y a veces altura.
- El **relieve** del horizonte: Sierra de San Javier y Aconquija, de SRTM vía Terrain Tiles de AWS, con curvatura terrestre.
- Los lugares de las misiones: nombres y posiciones de OSM.
- Los colores de taxis y patrulleros, las especies de árboles del centro (naranjos agrios, lapachos rosados y amarillos, fresnos, jacarandás) y la Plaza Independencia con su estatua de Lola Mora y la Fuente de los Leones. Todo esto está documentado con fuentes como Wikipedia, Wikimedia Commons, La Gaceta y la ordenanza municipal de taxis.

**Aproximado o estimado (y por qué):**

- **Alturas de los edificios:** los datos abiertos casi no traen alturas. Se usan las de OSM cuando existen (173 edificios); el resto se estima según la zona, con más torres en el microcentro y sobre las avenidas. Por eso las torres puntuales, como la Torre San Martín 930 (unos 90 m, la más alta de la ciudad), **no** están en su lugar con su altura real.
- **Manzanas incompletas:** el dataset de huellas no cubre todo. Comparándolo con imagen satelital, el centro está casi todo edificado, así que los frentes vacíos se completan con lotes estimados de 8 a 16 m de frente. Son unos 27 mil de los 66 mil edificios.
- **Fachadas:** son ocho estilos genéricos (colonial, comercial, departamentos, vidriado, casa baja, institucional, ladrillo visto y piedra) armados con módulos de fotos reales. No son las fachadas reales de cada edificio.
  - Solo 4 de los 32 módulos salen de fotos de Tucumán (Museo de Arte Sacro y Seminario Mayor). En Commons casi no hay fotos frontales usables de calles comerciales tucumanas, así que el resto sale de Buenos Aires y Córdoba, con tipologías equivalentes.
  - Varios módulos son simétricos (mitad espejada) y algunos tienen partes reconstruidas repitiendo la misma textura: la parte baja de una persiana, una reja tapada por plantas.
  - El vidrio de las oficinas se oscureció, porque el juego le suma el reflejo del cielo. Los tanques de agua de las azoteas y el tipo de baldosa de cada tramo de vereda se eligen al azar: son típicos del centro, pero no están relevados edificio por edificio.
- **Edificios emblemáticos:** la Casa de Gobierno, la Catedral, San Francisco (con los colores celeste y rosa de la restauración 2024), la Casa Histórica, el Teatro San Martín, La Merced, Santo Domingo, el Teatro Mercedes Sosa, la Estación Mitre, la ex Legislatura, la Estatua de la Libertad y la Fuente de los Leones son **maquetas simplificadas** sobre su huella real, basadas en fotos de Wikimedia Commons. La silueta, los colores y los elementos principales se parecen, pero la cantidad exacta de ventanas, los ornamentos y las alturas son aproximados. El Mercado del Norte se armó sin foto de referencia, así que es el menos fiel.
- Las **líneas de colectivo** no siguen recorridos reales: los colectivos circulan por calles anchas con colores variados, porque en Tucumán no hay una librea única.
- Los **comercios, carteles y personas** son genéricos: los carteles de negocios comunes ("FARMACIA", "ROTISERÍA"...) no usan marcas. Las excepciones son los lugares de referencia con su nombre real: Blue Bell, La Pizzada, hoteles con nombre en OpenStreetMap, hospitales, sanatorios y clínicas. Llevan solo el nombre, sin logotipos. Los colores de los carteles de hospitales siguen descripciones de fotos oficiales; los de Blue Bell y La Pizzada son genéricos porque no se verificaron.
- **Referencias nuevas de la plaza (iteración 5):**
  - El frente de Hacienda sobre Laprida es un **montaje**: la foto de 2023 muestra nítido un solo paño, que se repitió cinco veces. La cantidad de paños sale de una foto nocturna y de una postal de los años 20.
  - Ese frente mide unos 18 m, pero la huella de OSM tiene 26,7 m. El resto se completó con el mismo paño; puede que sea un anexo más bajo, no está verificado. El lateral de San Martín tampoco tiene foto y usa ese paño.
  - La foto de la Casa Nougués es de 2012, al atardecer, con ramas de un árbol de la plaza delante.
  - El **ex Hotel Corona** no tiene foto libre usable. Es un modelo según una foto de 2012 y La Gaceta (2004): basamento de 2 niveles y torre de 8 pisos. Su ancho (±5 m) y su uso actual no están verificados.
  - **La Continental** tampoco tiene foto: su fachada es una aproximación racionalista.
  - Las posiciones de Blue Bell y La Pizzada tienen un error posible de ±10 m.
- **Interior de las plazas:** OSM solo trae senderos en Independencia y Urquiza. El resto se trazó a ojo sobre imagen satelital (Esri World Imagery, usada solo como referencia visual y no incluida en el juego), cruzada con fotos y notas de prensa. La ubicación exacta de cada sendero, árbol, banco y farol es aproximada. También son aproximadas la posición de la estatua de Belgrano y la de Urquiza. La forma del monumento de Los Decididos no está verificada.
- **Fachadas fotográficas:** las fotos traen incorporados autos, peatones, postes y árboles que había cuando se tomaron. Algunas son de hace años. La de San Francisco muestra los colores anteriores a la restauración de 2024, porque no hay una foto frontal de día con los colores nuevos. La de la Estación Mitre cubre solo el cuerpo central. La Casa Histórica combina dos fotos, con un tramo de pared completado a mano. Seis edificios siguen con fachada pintada porque no hay foto usable: Correo, Santo Domingo, Tribunales, ex Legislatura, Colegio Nacional y Mercado del Norte. En la iteración 5 se buscó de nuevo en Commons y en Openverse (fotos de Flickr con licencia libre) y no apareció ninguna.
- **Plaza Urquiza:** está cerrada por remodelación desde agosto de 2026. En el juego figura como era antes de la obra.
- **Edificios de San Martín frente a la plaza:** están ubicados según la numeración (435 del Hotel Plaza y 471 del Teatro Mercedes Sosa como referencias); el ancho de cada lote es estimado. La Torre San Martín 930 todavía no está en el mapa.
- Los **monumentos** son maquetas simplificadas: silueta, material, orientación y alturas aproximadas según fotos y descripciones.
- Los **vehículos** son modelos genéricos inspirados en los que más circulan (sedán y hatch compactos, SUV, pick-up doble cabina, sedán clásico, colectivo de piso alto y moto chica), sin marcas ni logos. Las patentes son combinaciones al azar con los formatos argentinos.
- Se asumió **estacionamiento sobre la mano izquierda** en calles de un solo sentido, que es lo habitual en varias ciudades argentinas. No está verificado calle por calle.

## Estructura del proyecto

```
index.html              Página del juego (abre con doble clic)
dist/                   Juego compilado: game.js y game.css, más los datos: map-data.js (mapa), photo-data.js (fachadas de hitos),
                        facade-data.js (módulos de fachadas comunes) y tex-data.js (texturas de detalle)
src/                    Código fuente (Three.js, módulos ES)
  core/                 Configuración, entrada, audio sintetizado, utilidades
  render/               Renderizador, cielo y horas del día, texturas y fachadas procedurales, partículas
  world/                Datos del mapa, suelo y calles, edificios, hitos, vegetación, red vial, semáforos, colisiones, relieve
  vehicles/             Física, especificaciones, modelos procedurales, render instanciado
  peds/                 Modelo y animación de personas
  game/                 Jugador, cámara, tránsito, peatones, policía, conductor IA
  missions/             Gestor y las cuatro misiones
  ui/                   HUD, minimapa, mapa completo y menús
tools/
  build-map.mjs         Genera dist/map-data.js a partir de los datos crudos
  build-photos.mjs      Empaqueta las fachadas fotográficas de los hitos (dist/photo-data.js)
  build-facades.mjs     Empaqueta los módulos fotográficos de fachadas comunes (dist/facade-data.js)
  fetch-dem.mjs         Descarga el relieve
  build.mjs / serve.mjs Empaquetado (esbuild) y servidor de desarrollo
  raw/                  Datos crudos descargados: OSM, huellas ML, DEM y fotos de referencia
```

Para desarrollo hace falta Node.js 18 o superior:

```
npm install
npm run map      # regenera los datos del mapa (≈1 minuto)
npm run build    # compila el juego en dist/
npm run serve    # servidor en http://localhost:5173
```

## Atribuciones

- Mapa: © colaboradores de OpenStreetMap, bajo licencia ODbL.
- Huellas de edificios: Microsoft Global ML Building Footprints, bajo licencia ODbL.
- Relieve: Terrain Tiles en AWS Open Data (Mapzen, SRTM).
- Motor 3D: Three.js (licencia MIT).
- La imagen satelital (Esri World Imagery) se usó solo como guía visual. No está incluida en el juego.
- **Fotos de fachadas incluidas en el juego (dist/photo-data.js), rectificadas y recortadas a partir de estos archivos de Wikimedia Commons.** Las texturas derivadas de fotos CC BY-SA se comparten bajo la misma licencia.
- Casa de Gobierno: [Frente de la Casa de Gobierno de Tucumán.jpg](https://commons.wikimedia.org/wiki/File:Frente_de_la_Casa_de_Gobierno_de_Tucum%C3%A1n.jpg) — Dario Alpern — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- Catedral: [Catedral - panoramio (29).jpg](https://commons.wikimedia.org/wiki/File:Catedral_-_panoramio_(29).jpg) — Gervacio Rosales — [CC BY 3.0](https://creativecommons.org/licenses/by/3.0)
- Casa Histórica (segunda foto): [CasadeTucuman-julio2023 01.jpg](https://commons.wikimedia.org/wiki/File:CasadeTucuman-julio2023_01.jpg) — Ezarate — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- Basílica de San Francisco: [Iglesia de san francisco - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Iglesia_de_san_francisco_-_panoramio.jpg) — Gervacio Rosales — [CC BY 3.0](https://creativecommons.org/licenses/by/3.0)
- Casa Histórica: [CasadeTucuman-julio2023 02.jpg](https://commons.wikimedia.org/wiki/File:CasadeTucuman-julio2023_02.jpg) — Ezarate — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- Teatro San Martín: [Teatro San Martín 2012-09-28 21-02-21.jpg](https://commons.wikimedia.org/wiki/File:Teatro_San_Mart%C3%ADn_2012-09-28_21-02-21.jpg) — ebol94 — [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0)
- Jockey Club: [Jockey Club Tucuman.jpg](https://commons.wikimedia.org/wiki/File:Jockey_Club_Tucuman.jpg) — Jmmuguerza — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- ex Hotel Plaza: [Hotel Plaza (San Miguel de Tucuman).JPG](https://commons.wikimedia.org/wiki/File:Hotel_Plaza_(San_Miguel_de_Tucuman).JPG) — Robertoe — [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0)
- Caja Popular de Ahorros: [Jockey Club y entorno.jpg](https://commons.wikimedia.org/wiki/File:Jockey_Club_y_entorno.jpg) — Luis sreynoso — [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0)
- Federación Económica: [Federación Económica de Tucumán.JPG](https://commons.wikimedia.org/wiki/File:Federaci%C3%B3n_Econ%C3%B3mica_de_Tucum%C3%A1n.JPG) — Robertoe — [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0)
- Casa Padilla: [Casa Padilla - Tucumán - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Casa_Padilla_-_Tucum%C3%A1n_-_panoramio.jpg) — bullit — [CC BY 3.0](https://creativecommons.org/licenses/by/3.0)
- Basílica de La Merced: [Basílica de la Merced, Tucumán 2.jpg](https://commons.wikimedia.org/wiki/File:Bas%C3%ADlica_de_la_Merced,_Tucum%C3%A1n_2.jpg) — Jmmuguerza — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- Teatro Mercedes Sosa: [Teatro Mercedes Sosa, Tucumán.jpg](https://commons.wikimedia.org/wiki/File:Teatro_Mercedes_Sosa,_Tucum%C3%A1n.jpg) — Jmmuguerza — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- Estación Mitre: [Estación del Ferrocarril Mitre de San Miguel de Tucumán.jpg](https://commons.wikimedia.org/wiki/File:Estaci%C3%B3n_del_Ferrocarril_Mitre_de_San_Miguel_de_Tucum%C3%A1n.jpg) — Dario Alpern — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- Museo Timoteo Navarro: [Timoteo Navarro Museum of Art - Congreso de Tucumán 200 años de arte argentino (28010444225).jpg](https://commons.wikimedia.org/wiki/File:Timoteo_Navarro_Museum_of_Art_-_Congreso_de_Tucum%C3%A1n_200_a%C3%B1os_de_arte_argentino_(28010444225).jpg) — Secretaría de Cultura de la Nación — [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0)
- Secretaría de Hacienda (ex Banco Provincia): [Sala Bicentenario, Tucuman.jpg](https://commons.wikimedia.org/wiki/File:Sala_Bicentenario,_Tucuman.jpg) — Jmmuguerza — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- Casa Nougués (Ente Tucumán Turismo): [Casa del Turista 2.JPG](https://commons.wikimedia.org/wiki/File:Casa_del_Turista_2.JPG) — Constanza Benintende — [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0)
- Texturas de detalle de revoque y hormigón: [Poly Haven](https://polyhaven.com) (painted_plaster_wall, grey_plaster_02, concrete_wall_008, concrete_wall_004), CC0.
- **Módulos de fachada de los edificios comunes (dist/facade-data.js, fuente en tools/raw/facademods).** Son recortes rectificados y retocados de estos archivos de Wikimedia Commons, y los derivados de fotos CC BY-SA se comparten bajo la misma licencia. El detalle de cada módulo está en tools/raw/facademods/CREDITS.md.
- s0_0, s0_1: [Museo de Arte Sacro, Tucumán.jpg](https://commons.wikimedia.org/wiki/File:Museo_de_Arte_Sacro,_Tucum%C3%A1n.jpg) — Jmmuguerza — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- s0_2, s1_1: [Altos de Ezcurra.JPG](https://commons.wikimedia.org/wiki/File:Altos_de_Ezcurra.JPG) — Elsapucai — Public domain
- s0_3: [Altos de Elorriaga .jpg](https://commons.wikimedia.org/wiki/File:Altos_de_Elorriaga_.jpg) — Gabriela Farfan — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- s1_0: [Vendejo en strato Necochea, La Boca (Bonaero) 01.jpg](https://commons.wikimedia.org/wiki/File:Vendejo_en_strato_Necochea,_La_Boca_(Bonaero)_01.jpg) — RG72 — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- s1_2: [Street in BA 35.JPG](https://commons.wikimedia.org/wiki/File:Street_in_BA_35.JPG) — Anastasiya Lvova — [CC BY 3.0](https://creativecommons.org/licenses/by/3.0)
- s1_3: [Drugstore Funky (5423152561).jpg](https://commons.wikimedia.org/wiki/File:Drugstore_Funky_(5423152561).jpg) — Liam Quinn from Canada — [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0)
- s2_0: [Facultad de Ciencias Económicas Universidad Nacional de Córdoba 2011-06-29.jpg](https://commons.wikimedia.org/wiki/File:Facultad_de_Ciencias_Econ%C3%B3micas_Universidad_Nacional_de_C%C3%B3rdoba_2011-06-29.jpg) — Alakasam — [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0)
- s2_1: [Deheza 4868 saavedra caba.jpg](https://commons.wikimedia.org/wiki/File:Deheza_4868_saavedra_caba.jpg) — Fernando Martello — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- s2_2, s2_3: [Edificio serene en florida oeste.jpg](https://commons.wikimedia.org/wiki/File:Edificio_serene_en_florida_oeste.jpg) — Fernando Martello — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- s3_0, s3_1, s3_2, s3_3: [Av. Juana Manso, Puerto Madero, Buenos Aires (28342418873).jpg](https://commons.wikimedia.org/wiki/File:Av._Juana_Manso,_Puerto_Madero,_Buenos_Aires_(28342418873).jpg) — Andrew Milligan sumo — [CC BY 2.0](https://creativecommons.org/licenses/by/2.0)
- s4_0: [Casa Tacuarí 834, Constitución.jpg](https://commons.wikimedia.org/wiki/File:Casa_Tacuar%C3%AD_834,_Constituci%C3%B3n.jpg) — Roberto Fiadone — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)
- s4_1, s4_3: [Casas en Barrio La Nave, Caballito, Buenos Aires 11.jpg](https://commons.wikimedia.org/wiki/File:Casas_en_Barrio_La_Nave,_Caballito,_Buenos_Aires_11.jpg) — Roberto Fiadone — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- s4_2: [Casas en Barrio La Nave, Caballito, Buenos Aires 09.jpg](https://commons.wikimedia.org/wiki/File:Casas_en_Barrio_La_Nave,_Caballito,_Buenos_Aires_09.jpg) — Roberto Fiadone — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- s5_0, s5_1: [Seminario Mayor de Tucumán 05.jpg](https://commons.wikimedia.org/wiki/File:Seminario_Mayor_de_Tucum%C3%A1n_05.jpg) — Laura Fiorucci — [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0)
- s5_2, s5_3: [Buenos Aires - Barracas - E.T. 10 - 20071215.jpg](https://commons.wikimedia.org/wiki/File:Buenos_Aires_-_Barracas_-_E.T._10_-_20071215.jpg) — Taken by the uploader, w:es:Usuario:Barcex — [CC BY-SA 3.0](http://creativecommons.org/licenses/by-sa/3.0/)
- s6_0, s6_1: [Calle Jorge Luis Borges, Buenos Aires 05.jpg](https://commons.wikimedia.org/wiki/File:Calle_Jorge_Luis_Borges,_Buenos_Aires_05.jpg) — ProtoplasmaKid — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)
- s6_2, s6_3: [Edificio en Recoleta.JPG](https://commons.wikimedia.org/wiki/File:Edificio_en_Recoleta.JPG) — Gelpgim22 (Sergio Panei Pirau) — [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0)
- s7_0, s7_1: [Comisión Nacional Electoral - Buenos Aires.JPG](https://commons.wikimedia.org/wiki/File:Comisi%C3%B3n_Nacional_Electoral_-_Buenos_Aires.JPG) — Banfield — [CC BY-SA 2.5 ar](https://creativecommons.org/licenses/by-sa/2.5/ar/deed.en)
- s7_2, s7_3: [Club del Progreso, Sarmiento 1334.jpg](https://commons.wikimedia.org/wiki/File:Club_del_Progreso,_Sarmiento_1334.jpg) — Roberto Fiadone — [CC BY 4.0](https://creativecommons.org/licenses/by/4.0)
