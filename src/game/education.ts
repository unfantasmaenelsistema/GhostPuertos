import { AI_DIFFICULTY_META, AssetId, ChallengeId, GameConfig, PlayerId, PlayerState } from './types';

export interface AssetIntelCard {
  name: string;
  port: string;
  protocol: string;
  role: string;
  exposureRisk: string;
  attackVector: string;
  mitigations: string[];
  realCommand: string;
}

export const ASSET_INTEL_CARDS: Record<AssetId, AssetIntelCard> = {
  datacenter: {
    name: 'Centro de datos',
    port: '443/TCP',
    protocol: 'HTTPS',
    role: 'Aloja los servidores que dan servicio a toda la organización, también las webs públicas.',
    exposureRisk: 'Si cae, se paran los servicios. Si alguien entra, puede llegar desde ahí a otros sistemas internos.',
    attackVector: 'fallos en aplicaciones web, credenciales robadas o denegación de servicio.',
    mitigations: [
      'Separar los servidores públicos de la red interna.',
      'Usar TLS 1.2 o 1.3 y renovar los certificados de forma automática.',
      'Tener copias de seguridad que no se puedan modificar y ensayar la recuperación.',
    ],
    realCommand: 'nmap -p 443 --script ssl-enum-ciphers 10.0.10.5',
  },
  sql: {
    name: 'Clúster SQL',
    port: '5432/TCP',
    protocol: 'PostgreSQL',
    role: 'Guarda los datos de clientes, usuarios y operaciones.',
    exposureRisk: 'Una base de datos accesible desde Internet recibe intentos de acceso a diario. Si entran, pueden copiar, borrar o cifrar los datos.',
    attackVector: 'inyección SQL en la aplicación, contraseñas por defecto o copias sin proteger.',
    mitigations: [
      'No publicarla nunca en Internet: que solo pueda conectarse el servidor de la aplicación.',
      'Usar consultas parametrizadas y dar a cada aplicación solo los permisos que necesita.',
      'Cifrar los datos y las copias, y revisar los accesos raros.',
    ],
    realCommand: 'nmap -sV -p 5432 10.0.20.5',
  },
  firewall: {
    name: 'Cortafuegos',
    port: '8443/TCP',
    protocol: 'panel web de administración',
    role: 'Decide qué tráfico entra y sale de la red según unas reglas.',
    exposureRisk: 'Si su panel queda a la vista, quien entre puede cambiar las reglas y abrir la red entera.',
    attackVector: 'programa interno sin actualizar o reglas demasiado abiertas.',
    mitigations: [
      'Permitir el panel solo desde una red de administración y con segundo factor.',
      'Bloquear todo por defecto y abrir únicamente lo necesario.',
      'Actualizarlo pronto y repasar las reglas antiguas.',
    ],
    realCommand: 'nft list ruleset',
  },
  proxy: {
    name: 'Servidor VPN',
    port: '51820/UDP',
    protocol: 'WireGuard',
    role: 'Crea un túnel cifrado para trabajar desde fuera como si se estuviera en la oficina.',
    exposureRisk: 'Con una clave robada se entra en la red interna como si se fuera un empleado.',
    attackVector: 'claves copiadas de un portátil, equipos perdidos o servidores sin actualizar.',
    mitigations: [
      'Dar una clave distinta a cada equipo y anularla en cuanto se pierda.',
      'Limitar a qué puede llegar cada usuario una vez dentro.',
      'Vigilar conexiones a horas o desde lugares inusuales.',
    ],
    realCommand: 'wg show',
  },
  ssh: {
    name: 'Bastión SSH',
    port: '22/TCP',
    protocol: 'SSH',
    role: 'Único punto de paso para administrar los servidores a distancia.',
    exposureRisk: 'El puerto 22 es de los más escaneados de Internet. Quien entra obtiene una consola en la red interna.',
    attackVector: 'contraseñas probadas en masa o claves reutilizadas.',
    mitigations: [
      'Entrar con clave y no con contraseña, y no permitir el acceso directo de root.',
      'Limitar las direcciones que pueden conectarse y bloquear tras varios fallos.',
      'Guardar un registro de las sesiones.',
    ],
    realCommand: 'ss -tln "sport = :22"',
  },
};

export interface ChallengeDefinition {
  id: ChallengeId;
  title: string;
  description: string;
  maxShots?: number;
  minAliveAssets?: number;
  presetConfig: Partial<GameConfig>;
}

const CHALLENGE_BASE: Partial<GameConfig> = { mode: 'cpu', fireVariant: 'classic', extraTurnOnHit: true, allowAdjacent: false, enableNmap: true, enableSocTools: true };

export const GUIDED_CHALLENGES: readonly ChallengeDefinition[] = [
  {
    id: 'sql_hunter',
    title: 'Caza del clúster SQL',
    description: 'Derriba el clúster SQL en 18 disparos como máximo.',
    maxShots: 18,
    presetConfig: { ...CHALLENGE_BASE, difficulty: 'script_kiddie' },
  },
  {
    id: 'no_adjacency',
    title: 'Red segmentada',
    description: 'Derriba los 5 activos en 45 disparos. Nunca se tocan: aprovéchalo.',
    maxShots: 45,
    presetConfig: { ...CHALLENGE_BASE, difficulty: 'script_kiddie' },
  },
  {
    id: 'salvo_apt',
    title: 'Resistencia',
    description: 'Gana en modo ráfaga a la CPU difícil con al menos 2 activos en pie.',
    minAliveAssets: 2,
    presetConfig: { ...CHALLENGE_BASE, difficulty: 'apt_red_team', fireVariant: 'salvo', extraTurnOnHit: false },
  },
];

export function getChallengeById(id: ChallengeId | null): ChallengeDefinition | null {
  return GUIDED_CHALLENGES.find((c) => c.id === id) ?? null;
}

export type CliKind = 'start' | 'miss' | 'hit' | 'sunk' | 'nmap' | 'blocked' | 'decoy' | 'firewall' | 'honeypot' | 'ids' | 'ids_alert';

/** Orden real relacionada con cada suceso. Las direcciones son inventadas. */
export function buildRealCliCommand(kind: CliKind, coord = 'A1', portLabel = '443/HTTPS'): string {
  const port = portLabel.split('/')[0];
  const udp = port === '51820';
  const host = `10.0.${coord.charCodeAt(0) - 64}.${parseInt(coord.slice(1), 10)}`;
  switch (kind) {
    case 'start':
      return 'nmap -sn 10.0.0.0/20   # qué equipos responden';
    case 'miss':
      return `nc -zv -w 1 ${host} 443   # sin respuesta`;
    case 'hit':
      return udp ? `nmap -sU -p ${port} ${host}   # open|filtered: WireGuard no contesta a desconocidos` : `nmap -sS -p ${port} ${host}   # open`;
    case 'sunk':
      return `nmap -p ${port} ${host}   # closed: el servicio ya no escucha`;
    case 'nmap':
      return `nmap -sn ${host}/30   # descubre equipos sin mirar puertos`;
    case 'blocked':
      return `nmap -p 443 ${host}   # filtered: lo descarta un cortafuegos`;
    case 'decoy':
      return `ssh -p 2222 root@${host}   # contesta un señuelo que lo graba todo`;
    case 'firewall':
      return 'nft add rule inet filter input ip saddr 203.0.113.0/24 drop';
    case 'honeypot':
      return 'docker run -p 2222:2222 cowrie/cowrie';
    case 'ids':
      return 'suricata -c /etc/suricata/suricata.yaml -i eth0';
    case 'ids_alert':
      return 'tail -f /var/log/suricata/fast.log';
  }
}

export interface GlossaryItem {
  term: string;
  meta: string;
  summary: string;
}

export const GLOSSARY_CLI_ITEMS: GlossaryItem[] = [
  { term: 'nmap -sS -p 443 equipo', meta: 'Escaneo SYN', summary: 'Envía el primer paquete de una conexión TCP y no la termina. Según la respuesta, el puerto está abierto, cerrado o filtrado.' },
  { term: 'nmap -sn 10.0.2.0/30', meta: 'Descubrir equipos', summary: 'Pregunta qué direcciones de un bloque responden, sin mirar sus puertos. Se parece al escaneo 2×2 del juego.' },
  { term: 'nc -zv -w 1 equipo 22', meta: 'Probar un puerto', summary: 'Intenta conectar con un solo puerto y espera un segundo. Sin respuesta suele significar que algo lo filtra; «rechazado», que no hay nada escuchando.' },
  { term: 'ss -tuln', meta: 'Puertos a la escucha', summary: 'Muestra en Linux los puertos abiertos de tu propio equipo. Con permisos y -p dice también qué programa los usa.' },
  { term: 'nft list ruleset', meta: 'Reglas del cortafuegos', summary: 'Enseña las reglas de filtrado activas en Linux. Sirve para comprobar qué se permite de verdad.' },
  { term: 'suricata -i eth0', meta: 'Detectar intrusiones', summary: 'Observa el tráfico y avisa cuando coincide con un patrón sospechoso, como un barrido de puertos.' },
];

export const GLOSSARY_PHASES: GlossaryItem[] = [
  { term: '1. Reconocimiento', meta: 'Buscar', summary: 'Averiguar qué hay antes de actuar. En el juego: el escaneo 2×2 y disparar en damero.' },
  { term: '2. Enumeración', meta: 'Identificar', summary: 'Con un puerto abierto, saber qué servicio es. En el juego, el primer impacto te dice el puerto y con él el tamaño del activo.' },
  { term: '3. Explotación', meta: 'Insistir', summary: 'Concentrar el esfuerzo en lo encontrado. En el juego: seguir la línea hasta derribar el activo.' },
  { term: '4. Detección y respuesta', meta: 'Defender', summary: 'Darse cuenta y frenar el ataque. En el juego: el IDS avisa, el cortafuegos bloquea y el señuelo entretiene.' },
];

export const GLOSSARY_DEFENSES: GlossaryItem[] = [
  { term: 'Segmentación', meta: 'Separar', summary: 'Dividir la red en zonas para que quien entre en una no llegue a las demás.' },
  { term: 'Mínimo privilegio', meta: 'Limitar', summary: 'Dar a cada persona y programa solo los permisos que necesita.' },
  { term: 'Segundo factor', meta: 'Confirmar', summary: 'Pedir algo más que la contraseña. Frena casi todos los accesos con contraseñas robadas.' },
  { term: 'Defensa en profundidad', meta: 'Combinar', summary: 'Varias medidas distintas: si falla una, quedan las otras.' },
  { term: 'Señuelo (honeypot)', meta: 'Engañar', summary: 'Un sistema falso y vigilado. Nadie debería usarlo, así que cualquier visita es sospechosa.' },
  { term: 'Permiso por escrito', meta: 'Lo primero', summary: 'Escanear equipos ajenos sin autorización puede ser delito. Practica solo con los tuyos o con permiso.' },
];

export interface AfterActionReport {
  accuracy: number;
  /** Ahorro de disparos frente a tirar al azar hasta lograr los mismos impactos */
  savedVsRandomPct: number | null;
  recommendations: string[];
  markdown: string;
}

export function computeAfterActionReport(params: {
  config: GameConfig;
  winner: PlayerId;
  turn: number;
  players: Record<PlayerId, PlayerState>;
  playerId: PlayerId;
}): AfterActionReport {
  const { config, winner, turn, players, playerId } = params;
  const me = players[playerId];
  const s = me.stats;
  const pct = (p: PlayerState) => (p.stats.shotsFired ? Math.round((p.stats.hits / p.stats.shotsFired) * 100) : 0);
  const accuracy = pct(me);
  // Sacando casillas al azar sin repetir, el impacto n.º h de 17 llega de media en el disparo h·101/18
  const savedVsRandomPct = s.hits > 0 ? Math.round((1 - s.shotsFired / ((s.hits * 101) / 18)) * 100) : null;

  const recommendations: string[] = [];
  if (config.enableNmap && !s.nmapUsed) recommendations.push('No usaste Nmap. Un escaneo 2×2 no gasta turno y descarta o confirma cuatro casillas.');
  if (config.enableSocTools && !s.idsUsed) recommendations.push('No activaste el IDS. Avisa cuando el rival dispara junto a un activo, y así sabes dónde poner el cortafuegos.');
  if (config.enableSocTools && !s.firewallUsed) recommendations.push('No usaste el cortafuegos. Rinde más cuando el rival ya ha tocado un activo y va a rematarlo.');
  if (config.enableSocTools && !s.honeypotUsed) recommendations.push('No colocaste el señuelo. Cerca de un activo tocado puede quitarle un turno al rival.');
  if (accuracy < 30) recommendations.push('Dispara en damero: todos los activos ocupan al menos dos casillas, así que basta con probar la mitad del tablero.');
  if (!config.allowAdjacent) recommendations.push('Los activos no se tocan: cuando cae uno, las casillas de alrededor están vacías.');
  recommendations.splice(4);

  const saved = savedVsRandomPct === null ? 'sin impactos' : savedVsRandomPct >= 0 ? `${savedVsRandomPct} % menos de disparos` : `${-savedVsRandomPct} % más de disparos`;
  const row = (p: PlayerState) => `| ${p.label} | ${pct(p)} % | ${p.stats.shotsFired} | ${p.stats.bestStreak} | ${p.assets.filter((a) => !a.sunk).length}/5 |`;
  const markdown = [
    '# Informe de la partida — GhostPuertos',
    '',
    `- **Gana**: ${players[winner].label}`,
    `- **Rival**: ${config.mode === 'cpu' ? `CPU, nivel ${AI_DIFFICULTY_META[config.difficulty].shortLabel.toLowerCase()}` : 'otra persona'}`,
    `- **Modo**: ${config.fireVariant === 'salvo' ? 'ráfaga' : config.extraTurnOnHit ? 'un disparo, repite si acierta' : 'un disparo por turno'}`,
    `- **Turnos**: ${turn}`,
    '',
    `## ${me.label}`,
    `- **Disparos**: ${s.shotsFired} (${s.hits} impactos)`,
    `- **Precisión**: ${accuracy} %`,
    `- **Frente a disparar al azar**: ${saved}`,
    `- **Activos derribados**: ${s.sunkAssets}/5`,
    `- **Nmap**: ${s.nmapUsed ? `usado, ${s.nmapTargetsFound} casillas detectadas` : 'sin usar'}`,
    `- **Cortafuegos**: ${s.firewallUsed ? `${s.blockedByFirewall} disparos bloqueados` : 'sin usar'}`,
    `- **Señuelo**: ${s.honeypotUsed ? (s.decoysTriggeredByEnemy ? 'el rival cayó' : 'el rival no cayó') : 'sin usar'}`,
    `- **IDS**: ${s.idsUsed ? `${s.idsAlerts} avisos` : 'sin usar'}`,
    '',
    '## Comparación',
    '| Jugador | Precisión | Disparos | Mejor racha | En pie |',
    '| --- | :---: | :---: | :---: | :---: |',
    row(players.p1),
    row(players.p2),
    '',
    '## Para la próxima',
    ...recommendations.map((r) => `- ${r}`),
  ].join('\n');

  return { accuracy, savedVsRandomPct, recommendations, markdown };
}
