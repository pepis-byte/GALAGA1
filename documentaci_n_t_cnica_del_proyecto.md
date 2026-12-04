# Documentación Técnica del Proyecto (Motor 3D, Físicas, Niveles y Audio 3D)

## 1. Arquitectura General del Sistema

El proyecto utiliza una arquitectura modular basada en **ES Modules**, separando la capa de renderizado (**Three.js** + **WebXR**), la simulación física (**Cannon-es**), la gestión de estado y el audio espacializado (**Web Audio API**).

| Módulo | Responsabilidad Principal |
| :--- | :--- |
| `js/config.js` | Constantes de balanceo, parámetros de física, rutas de modelos 3D, texturas y sonidos (`ASSETS.sounds`), y máscaras de colisión (`GROUP`). |
| `js/state.js` | Estado mutable global de la sesión (salud, temporizador de partida, enemigos activos, interruptores, portal y teclas pulsadas). |
| `js/world.js` | Escena 3D, cámara en 1ª persona / rig VR (Quest 3), entorno HDR panorámico sin niebla, iluminación direccional con sombras, construcción de salas/obstáculos y sonido 3D del portal. |
| `js/physics.js` | Mundo físico `CANNON.World`, gravedad, materiales de contacto sin fricción lateral y registro de colisiones. |
| `js/character.js` | Controlador del jugador (cápsula física compuesta), detección de apoyo en bordes/esquinas/rampas con *Coyote Time*, ataque en arco frontal y disparo de sonido de salto. |
| `js/entities.js` | Fábrica y ciclo de vida de enemigos (Tipo 1 Rojo: Gato McDonald `macdonald cat.fbx`; Tipo 2 Azul: Rata `RAT.fbx`), ítems curativos PBR (`avocado.fbx`) y emisores de audio 3D dinámicos por enemigo. |
| `js/levels.js` | Definición declarativa de los 3 niveles, incluyendo el generador procedural del Nivel 3 (ascenso, puente de conexión, cuerda floja híbrida zigzag/recta y caracol final). |
| `js/audio.js` | Motor de audio nativo de Three.js (`AudioListener`, `Audio` plano y `PositionalAudio` 3D) con desbloqueo automático por interacción del usuario. |
| `js/main.js` | Bucle principal (`renderer.setAnimationLoop` con `performance.now()`), sincronización física-visual, actualización del HUD y flujo de victoria/derrota. |

---

## 2. Sistema de Colisiones, Plataformas y Salto en Esquinas

### 2.1. Dualidad Visual vs. Física
Cada elemento del escenario tiene dos representaciones sincronizadas:
* **Visual (Three.js)**: Mallas `BoxGeometry` o `CylinderGeometry` con texturas repetidas (`crate`, `catwalk`, `rack`, `pillar`). Se eliminaron los barandales amarillos de las pasarelas para permitir saltos libres desde cualquier borde.
* **Física (Cannon-es)**: Cuerpos estáticos (`mass: 0`, grupo `GROUP.OBSTACLE`) con sus mismas dimensiones y rotaciones (`rotX`, `rotY`).

### 2.2. Detección de Suelo, Rampas y Esquinas (`js/character.js`)
Para garantizar que el jugador pueda saltar desde **cualquier plataforma elevada, cilindro, rampa inclinada o esquina**, `refreshGroundedState(delta)` combina tres mecanismos:
1. **Contactos reales del solver (`physicsWorld.contacts`)**: Inspecciona todas las colisiones activas del `playerBody` y verifica si la normal de impacto apunta hacia arriba (`normalUp > 0.35`).
2. **Tolerancia de borde con radio completo (`edgeMargin = CONFIG.PLAYER_RADIUS + 0.12`)**: Permite detectar apoyo incluso cuando el centro del jugador ya sobresale del borde o esquina de una caja/cilindro.
3. **Coyote Time (`0.14 s`)**: Mantiene habilitado el salto durante 140 milisegundos tras abandonar un borde para que los saltos al límite respondan con fluidez.

---

## 3. Diseño de Niveles y Nivel 3 (`js/levels.js`)

### 3.1. Cómo leer y modificar obstáculos
Cada objeto en `obstacles` o `ramps` acepta las siguientes propiedades:
* `shape`: `"cylinder"` o caja por defecto (`"box"`).
* `kind`: `"crate"`, `"catwalk"`, `"rack"` o `"pillar"` (define la textura y material).
* `x, y, z`: Coordenadas del centro del objeto en el espacio.
* `w, h, d` (cajas) o `r, h` (cilindros): Dimensiones totales en metros.
* `rotX` / `rotY`: Rotación en radianes (utilizada en rampas y en la cuerda floja en zigzag).

### 3.2. Estructura del Nivel 3 ("Ascenso Aéreo y Cuerda Floja")
Construido por `buildChallengingAscentLevel({ targetHeight: 42 })`:
1. **Tramo 1 (Ascenso Norte)**: 16 plataformas cilíndricas escalonadas desde `Y = 0` hasta `Y = 24 m` con puente de conexión directo hacia el Oeste.
2. **Tramo 2 (Cuerda Floja Híbrida a `Y = 24 m`)**:
   * **Primera mitad (Zigzag estrecho)**: Vigas diagonales de `0.46 m` y `0.44 m` de ancho (`rotY: ±0.53..0.59 rad`) con un vértice cilíndrico pequeño (`r: 0.9 m`) que conducen al interruptor central.
   * **Segunda mitad (Recta estrecha en subida)**: Pasarela recta de `0.40 m` de ancho y `15.6 m` de largo que conecta con la plataforma de salida Este (`17.5, 24.8, -21.5`).
3. **Tramo 3 (Caracol Final)**: 13 pilares en espiral cerrada que parten directamente desde el borde de la plataforma de salida Este y ascienden hasta el disco meta en `(0, 42, 0)`.

---

## 4. Sistema de Audio 3D Espacializado y Plano (`js/audio.js`)

El motor utiliza `THREE.AudioListener` anclado a la `camera` (compatible tanto con cámara FPS como con visor WebXR Meta Quest 3):

| Archivo en `assets/sonidos/` | Tipo de Audio | Comportamiento en el Juego |
| :--- | :--- | :--- |
| `ambiente1.mp3` | `THREE.Audio` (Plano / Global) | Suena en bucle continuo al **50% de volumen (`0.5`)** en todas las salas tras la primera interacción del usuario. |
| `jump.mp3` | `THREE.Audio` (Plano / Global) | Se reproduce cada vez que el jugador ejecuta un salto válido con `Espacio`. |
| `portal_idle.mp3` | `THREE.PositionalAudio` (3D) | Anclado al grupo del portal de salida; suena en bucle con atenuación por distancia (`refDistance: 3.5`, `maxDistance: 28`). |
| `portal_pase.mp3` | `THREE.Audio` (Plano / Global) | Se reproduce al cruzar el portal desbloqueado para avanzar de nivel o completar el juego. |
| `rat1.mp3` | `THREE.PositionalAudio` (3D) | Asociado a enemigos **Tipo 1 (Rojo)**. Emite cada **5.0 s** a larga distancia y acelera progresivamente hasta **1.1 s** al acercarse al jugador. |
| `rat2.mp3` | `THREE.PositionalAudio` (3D) | Asociado a enemigos **Tipo 2 (Azul)** con la misma curva dinámica de frecuencia (`5.0 s` → `1.1 s`) y posicionamiento 3D. |