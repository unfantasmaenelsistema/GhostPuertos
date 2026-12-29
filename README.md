<p align="center"><img src="public/logo.png" alt="Un Fantasma en el Sistema" width="110"></p>

# GhostPuertos

Juego de estrategia por casillas: encuentra los 5 activos de la red rival antes de que caigan los tuyos. Contra la CPU o entre dos personas, en la misma pantalla.

**[Jugar en el navegador](https://unfantasmaenelsistema.github.io/GhostPuertos/)** · sin instalar nada y sin registro

![Partida contra la CPU](docs/screenshots/juego.png)

| Colocar la red | Ficha de un activo | Móvil |
| --- | --- | --- |
| ![Colocación de los activos](docs/screenshots/despliegue.png) | ![Ficha del clúster SQL](docs/screenshots/ficha.png) | ![Partida en un móvil](docs/screenshots/movil.png) |

## Cómo se juega

1. **Coloca tu red** en un tablero de 10×10: centro de datos (5 casillas), clúster SQL (4), cortafuegos (3), servidor VPN (3) y bastión SSH (2).
2. **Dispara** a una casilla de la red rival. Al acertar se ve el puerto abierto, que indica de qué activo se trata. De inicio, acertar da otro disparo.
3. **Gana** quien derriba antes los 5 activos.

También hay modo **ráfaga**, con tantos disparos por turno como activos te queden en pie, y tres **desafíos** con condiciones fijas.

Cada herramienta se usa una vez y no gasta turno:

| Herramienta | Qué hace |
| --- | --- |
| Nmap | Cuenta las casillas ocupadas en una zona 2×2 del rival |
| Señuelo | Casilla vacía que parece un servicio |
| Cortafuegos | Bloquea los disparos a una zona 2×2 durante 2 turnos del rival |
| IDS | Avisa si un disparo fallido cae junto a uno de tus activos |

La partida se guarda sola en el navegador. Los tableros se manejan también con las flechas y Enter.

## Qué se aprende

- **Servicios y puertos:** cada activo tiene una ficha con su función, sus riesgos y cómo protegerlo.
- **Órdenes reales:** el registro puede mostrar una orden relacionada con cada suceso (`nmap`, `nc`, `nft`, `suricata`).
- **Buscar con método:** el mapa de probabilidad enseña dónde caben los activos que faltan, y al final hay un informe con consejos.

## Límites

- Es una simplificación: un puerto abierto no significa que un sistema caiga, y las direcciones de los ejemplos son inventadas.
- La CPU no usa herramientas.
- Se juega en un solo dispositivo; no hay partidas en red.
- La aplicación no escanea ni se conecta a ningún sistema. Escanear equipos ajenos sin permiso puede ser delito.

## Desarrollo

Hace falta [Bun](https://bun.sh/).

```bash
bun install
bun run dev      # http://localhost:3000
bun run lint     # tipos
bun run test     # reglas, CPU y partidas completas
bun run build
```

React, TypeScript, Vite y Tailwind. Sin servidor: todo ocurre en el navegador.

## Licencia

[MIT](LICENSE).

Proyecto educativo independiente de [Un Fantasma en el Sistema](https://www.unfantasmaenelsistema.com/), sin relación con los fabricantes de otros juegos de mesa.
