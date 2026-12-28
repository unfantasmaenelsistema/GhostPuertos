# PORTSCAN: Guerra de Redes

Juego táctico de **Hundir la Flota (Battleship)** ambientado en ciberseguridad, diseñado como una consola radar doble de 10×10. Funciona **100% en el cliente** (sin backend, sin base de datos ni API keys) y está configurado con rutas relativas (`base: './'`) listo para desplegar en **GitHub Pages**.

---

## Características principales

- **Consola radar doble 10×10**:
  - **TU INFRAESTRUCTURA (Red Propia)**: tus 5 activos desplegados con siluetas SVG personalizadas, impactos recibidos, zona Firewall ACL 2×2, señuelo Honeypot y alertas IDS.
  - **RED OBJETIVO (Escaneo de Puertos)**: cuadrícula de ataque con marcadores diferenciados para *Timeout / Agua* (gris apagado), *Brecha / Impacto* (rojo pulsante), *Servicio Caído / Hundido* (contorno naranja/rojo bloqueado con icono de candado roto) y *Señuelo / Honeypot* (ámbar).
  - En escritorio ambos tableros se muestran simultáneamente; en móvil se alternan con pestañas claras.
- **3 modos de juego**:
  - **1 Jugador vs CPU** con 3 niveles de inteligencia artificial.
  - **2 Jugadores Local (Pass & Play)** con pantalla de relevo totalmente opaca para ocultar la red del operador anterior.
  - **Desafíos SOC guiados**: 3 misiones preconfiguradas (*Caza del Clúster SQL*, *Red Segmentada* y *Resistencia Ráfaga*) con seguimiento en vivo durante la partida.
- **2 variantes de disparo**:
  - **Clásico**: 1 disparo por turno, con opción de **turno extra al impactar**.
  - **Modo Ráfaga / Salvo**: lanzas tantos disparos por turno como activos propios sigan en pie y se resuelven juntos.
- **Herramientas tácticas SOC (1 uso por partida y jugador)**:
  - **Nmap (Radar 2×2)**: escaneo sin daño que revela cuántos activos hay en un cuadrante 2×2.
  - **Honeypot (Señuelo 1×1)**: casilla trampa que absorbe un disparo enemigo sin causar daño real.
  - **Firewall ACL 2×2**: bloquea un cuadrante 2×2 de tu red durante 2 turnos rivales.
  - **Sensor IDS**: alerta temprana cuando el rival escanea junto a un activo tuyo y resalta el activo en peligro.
- **Funciones educativas integradas**:
  - **Mapa de calor de la IA (modo aprendizaje)**: superposición en tiempo real sobre la *Red Objetivo* con el peso probabilístico que calcula el motor *APT / Red Team* y la casilla óptima resaltada.
  - **Fichas técnicas de ciberseguridad**: tarjeta educativa al derribar cada activo enemigo (también consultable en cualquier momento haciendo clic en cualquier fila de los paneles de flota) con función del servicio, riesgo real, mitigaciones *Blue Team* y comando de auditoría.
  - **Consola didáctica (`CLI`)**: interruptor que añade el comando real equivalente (`nmap`, `nc`, `nft`, `docker run cowrie`, `suricata`) bajo cada evento del registro.
  - **Glosario interactivo**: accesible desde la barra superior con 4 pestañas (*Activos y puertos*, *Comandos CLI*, *Kill Chain* y *Buenas prácticas*).
  - **Informe Post-Incidente (After-Action Report)**: pestaña en la pantalla final con eficiencia frente a búsqueda aleatoria (~95 disparos), uso de herramientas SOC, recomendaciones personalizadas y botones para **Copiar Markdown** o **Descargar `.md`**.
- **Audio sintetizado (Web Audio API)**: ping de radar/sonar, barrido Nmap, paquete rechazado/agua, impacto de brecha, explosión digital al derribar un servicio, victoria y derrota, con botón de silencio (`M`).
- **Autoguardado en `localStorage`**: la partida se guarda tras cada acción (esquema v2) y muestra el botón **Continuar partida** al recargar.

---

## Los 5 activos de red

| Activo | Equivalente clásico | Tamaño | Puerto / Servicio |
| --- | --- | :---: | --- |
| **Datacenter Core** | Portaaviones | 5 casillas | `443/HTTPS` |
| **Clúster SQL** | Acorazado | 4 casillas | `5432/PGSQL` |
| **Firewall Perimetral** | Crucero | 3 casillas | `8443/WAF` |
| **Nodo Proxy / VPN** | Submarino | 3 casillas | `51820/WG` |
| **Bastión SSH** | Destructor | 2 casillas | `22/SSH` |

Total por red: **17 casillas objetivo**.

---

## Cómo jugar

### 1. Configuración inicial
Al abrir la aplicación elige:
- **Modo de juego**: *1 Jugador vs CPU* (selecciona dificultad), *2 Jugadores Local* o *Desafíos SOC* (elige una de las 3 misiones guiadas).
- **Variante de disparo**: *Clásico* (con o sin *turno extra al impactar*) o *Modo Ráfaga / Salvo*.
- **Opciones tácticas y educativas**: *Permitir activos adyacentes*, *Herramienta Nmap (Radar 2×2)* y *Herramientas SOC (Honeypot, ACL, IDS)*.

Si hay una partida inacabada guardada en el navegador, aparecerá un aviso con el botón **Continuar partida**.

### 2. Fase de despliegue
Coloca los 5 activos en **TU INFRAESTRUCTURA**:
- Haz **clic** en un activo del panel lateral y luego en la cuadrícula, o **arrástralo** directamente.
- La vista previa se muestra en **verde** si la posición es válida o en **rojo** si se sale del tablero, se solapa o infringe la regla de adyacencia.
- Haz clic sobre un activo ya colocado para recolocarlo.
- Usa **Aleatorio** para generar una red válida al instante, **Limpiar** para vaciar el tablero e **Iniciar Operación** cuando estén los 5 colocados.
- En **2 Jugadores Local**, tras confirmar el Operador 1 aparece la pantalla opaca de cambio de turno para que el Operador 2 despliegue su red sin ver la del rival.

### 3. Combate y aprendizaje
- En modo **Clásico**, haz clic en una casilla sin escanear de **RED OBJETIVO** para lanzar un escaneo.
- En modo **Ráfaga / Salvo**, selecciona tantas casillas como activos propios sigan en pie y pulsa **Lanzar Ráfaga**.
- Pulsa **Nmap**, **Honeypot**, **ACL 2×2** o **IDS** en el panel lateral para activar cada herramienta táctica (1 carga por partida y jugador).
- Activa **Mapa de calor IA (aprendizaje)** para ver en tiempo real las probabilidades de impacto calculadas por el motor *APT / Red Team*.
- Pulsa **CLI** en el encabezado de la consola para mostrar los comandos equivalentes reales, o **Glosario** en la barra superior para consultar puertos, CLI, *Kill Chain* y buenas prácticas defensivas.
- Haz clic en cualquier activo de los paneles de flota para abrir su ficha técnica educativa (también se abre automáticamente al derribar un activo enemigo, con opción de desactivar la apertura automática).
- Al terminar la partida se revelan los activos ocultos y puedes alternar entre **Resumen** e **Informe Post-Incidente** (copiable o descargable en `.md`).

### Atajos de teclado

| Tecla | Acción |
| :---: | --- |
| `R` | Rotar activo (Horizontal / Vertical) durante el despliegue |
| `Clic derecho` | Rotar activo colocado o cambiar orientación durante el despliegue |
| `M` | Silenciar / activar efectos de sonido |
| `Esc` / `P` | Cancelar herramienta activa o pausar / reanudar la partida |
| `Enter` / `Espacio` | Iniciar despliegue desde la pantalla de configuración |

---

## Desafíos SOC guiados

| Desafío | Objetivo | Configuración |
| --- | --- | --- |
| **Caza del Clúster SQL** | Derriba el Clúster SQL (4 casillas) en máximo 14 disparos | Clásico vs Analista SOC |
| **Red Segmentada** | Derriba los 5 activos (17 casillas) en máximo 40 disparos | Sin adyacencia vs Analista SOC |
| **Resistencia Ráfaga** | Gana conservando al menos 2 activos propios en pie | Modo Salvo vs APT / Red Team |

---

## Niveles de inteligencia artificial (CPU)

1. **Script Kiddie (Fácil)**: selecciona casillas aleatorias sin repetir.
2. **Analista SOC (Media)**: aplica el algoritmo clásico *Caza y Destrucción* con patrón de paridad tipo tablero de ajedrez. Al detectar un impacto prioriza las 4 casillas ortogonales adyacentes y bloquea el eje horizontal o vertical hasta derribar el activo.
3. **APT / Red Team (Difícil)**: calcula un **mapa de densidad probabilística en tiempo real** usando los tamaños de los activos enemigos que aún siguen vivos, respetando la regla de adyacencia y reforzando las configuraciones que cruzan impactos activos. Este mismo mapa alimenta la superposición opcional *Mapa de calor IA*.

---

## Desarrollo local y pruebas

Requisitos: **Node.js 20+** y **npm**.

```bash
# Instalar dependencias
npm install

# Iniciar servidor de desarrollo (puerto 3000)
npm run dev

# Comprobar tipos con TypeScript
npm run lint

# Ejecutar pruebas unitarias (reglas, herramientas SOC, desafíos, Salvo, Nmap e IA)
npx --yes tsx --test src/game/rules.test.ts

# Generar build de producción en ./dist
npm run build

# Previsualizar el build de producción
npm run preview
```

También puedes abrir la aplicación con el parámetro `?autostart=1` para saltar la pantalla de configuración e iniciar una partida rápida contra la CPU con redes aleatorias.

---

## Despliegue en GitHub Pages

El proyecto ya incluye `base: './'` en `vite.config.ts`, por lo que todos los archivos generados en `dist/` usan rutas relativas.

### Opción rápida con GitHub Actions
Crea el archivo `.github/workflows/pages.yml` en tu repositorio:

```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: ["main"]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build-and-deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
      - id: deployment
        uses: actions/deploy-pages@v4
```

Después, en **Settings → Pages** del repositorio, selecciona **Source: GitHub Actions**.

---

## Estructura del proyecto

```text
├── index.html                   # Título, metadatos y tipografías (Barlow, JetBrains Mono)
├── vite.config.ts               # Configuración Vite con base: './' para GitHub Pages
└── src/
    ├── App.tsx                  # Estado global, turnos, IA, herramientas SOC, desafíos y autoguardado
    ├── index.css                # Tema Tailwind v4, animaciones radar y estilos de consola
    ├── game/
    │   ├── types.ts             # Tipos, constantes, herramientas SOC y desafíos
    │   ├── rules.ts             # Validación, despliegue, disparos, Nmap, Honeypot, ACL, IDS y storage v2
    │   ├── ai.ts                # IA Fácil, Media (Hunt & Target) y Difícil (densidad probabilística)
    │   ├── education.ts         # Fichas de activos, glosario, comandos CLI, desafíos e informe Markdown
    │   ├── audio.ts             # Sintetizador de efectos de sonido con Web Audio API
    │   └── rules.test.ts        # Pruebas unitarias con node:test
    └── components/
        ├── TacticalGrid.tsx     # Cuadrícula 10×10 con mapa de calor IA, ACL 2×2, Honeypot e IDS
        ├── NetworkAssetSvg.tsx  # Siluetas SVG de los 5 activos, icono de caída y logotipo
        ├── PlacementDock.tsx    # Panel de despliegue y controles de rotación
        ├── FleetStatusPanel.tsx # Estado visual de flota (clicable para ver fichas educativas)
        ├── ConsoleLogPanel.tsx  # Registro tipo terminal en vivo con toggle CLI
        ├── AssetIntelModal.tsx  # Ficha técnica educativa por activo de red
        ├── GlossaryModal.tsx    # Glosario interactivo con 4 pestañas
        ├── ConfigModal.tsx      # Modal inicial (1J, 2J y Desafíos SOC)
        ├── HandoffScreen.tsx    # Pantalla opaca de relevo para Pass & Play
        └── GameOverModal.tsx    # Resumen final e Informe Post-Incidente exportable en Markdown
```
