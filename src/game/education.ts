import {
  AiDifficulty,
  AssetId,
  ChallengeId,
  FireVariant,
  GameConfig,
  PlayerId,
  PlayerState,
} from './types';

export interface AssetIntelCard {
  assetId: AssetId;
  name: string;
  classicName: string;
  port: string;
  protocol: string;
  role: string;
  exposureRisk: string;
  mitigations: string[];
  realCommand: string;
  attackVector: string;
}

export const ASSET_INTEL_CARDS: Record<AssetId, AssetIntelCard> = {
  datacenter: {
    assetId: 'datacenter',
    name: 'Datacenter Core',
    classicName: 'Portaaviones (5)',
    port: '443',
    protocol: 'HTTPS / TLS 1.3',
    role: 'Nodo principal de cómputo, enrutamiento y servicios web públicos críticos.',
    exposureRisk:
      'Su compromiso permite exfiltración masiva, interrupción global del servicio y movimiento lateral hacia toda la red interna.',
    mitigations: [
      'Aplicar TLS 1.3 estricto, HSTS y rotación automatizada de certificados.',
      'Segmentar la carga crítica en VLAN/subredes aisladas con políticas zero-trust.',
      'Mantener balanceo de carga redundante, copias inmutables y monitoreo SIEM 24/7.',
    ],
    realCommand: 'nmap -sS -sV -p 443 --script ssl-enum-ciphers 10.0.10.x',
    attackVector: 'Explotación de vulnerabilidades web, robo de credenciales o ataques DDoS.',
  },
  sql: {
    assetId: 'sql',
    name: 'Clúster SQL',
    classicName: 'Acorazado (4)',
    port: '5432',
    protocol: 'PostgreSQL / TCP',
    role: 'Almacenamiento central de datos transaccionales, usuarios e información sensible.',
    exposureRisk:
      'Exponer el puerto 5432 a redes no confiables facilita inyección SQL, fuerza bruta, robo de tablas o cifrado por ransomware.',
    mitigations: [
      'Nunca exponer la base de datos a Internet; restringir el acceso únicamente al backend autorizado.',
      'Usar consultas parametrizadas y principio de mínimo privilegio por rol de aplicación.',
      'Cifrar datos en reposo y tránsito, y activar auditoría de consultas anómalas.',
    ],
    realCommand: 'nmap -sS -p 5432 --script pgsql-brute 10.0.20.x',
    attackVector: 'Inyección SQL, credenciales por defecto o backups accesibles sin cifrar.',
  },
  firewall: {
    assetId: 'firewall',
    name: 'Firewall Perimetral',
    classicName: 'Crucero (3)',
    port: '8443',
    protocol: 'WAF / HTTPS Admin',
    role: 'Primera línea de defensa que filtra tráfico HTTP/TCP según reglas de seguridad y firmas.',
    exposureRisk:
      'Si el plano de administración queda abierto o mal configurado, un atacante puede desactivar reglas ACL y dejar ciega la red.',
    mitigations: [
      'Aislar el panel de gestión (8443) en una red administrativa accesible solo vía VPN + MFA.',
      'Aplicar política default-deny (bloquear todo por defecto salvo puertos estrictamente necesarios).',
      'Actualizar firmas WAF y revisar logs de conexiones denegadas periódicamente.',
    ],
    realCommand: 'nft list ruleset && nmap -sA -p 8443 10.0.1.x',
    attackVector: 'Fallas de firmware sin parchear o reglas demasiado permisivas (0.0.0.0/0).',
  },
  proxy: {
    assetId: 'proxy',
    name: 'Nodo Proxy / VPN',
    classicName: 'Submarino (3)',
    port: '51820',
    protocol: 'WireGuard / UDP',
    role: 'Túnel cifrado que oculta topología interna y permite acceso remoto seguro.',
    exposureRisk:
      'Una clave privada filtrada o un proxy abierto permite suplantar equipos internos y eludir controles perimetrales.',
    mitigations: [
      'Usar llaves efímeras o certificados de cliente con revocación rápida y MFA.',
      'Aplicar split-tunneling controlado y microsegmentación por perfil de usuario.',
      'Monitorizar picos de tráfico saliente inusual o conexiones desde ubicaciones atípicas.',
    ],
    realCommand: 'wg show all && nmap -sU -p 51820 10.0.5.x',
    attackVector: 'Robo de claves de túnel, DNS leaks o servidores VPN sin parchear.',
  },
  ssh: {
    assetId: 'ssh',
    name: 'Bastión SSH',
    classicName: 'Destructor (2)',
    port: '22',
    protocol: 'OpenSSH / TCP',
    role: 'Servidor de salto (jump host) que centraliza la administración remota de sistemas.',
    exposureRisk:
      'Es uno de los objetivos más escaneados en Internet: un acceso exitoso otorga control de consola sobre servidores internos.',
    mitigations: [
      'Deshabilitar acceso por contraseña y login directo de root; exigir claves Ed25519 + MFA.',
      'Limitar IPs permitidas y desplegar Fail2ban o rate-limiting ante fuerza bruta.',
      'Registrar todas las sesiones SSH (auditd / bastión con grabación de comandos).',
    ],
    realCommand: 'ss -tulnp | grep :22 && nmap -sS -p 22 10.0.2.x',
    attackVector: 'Fuerza bruta automatizada, claves reutilizadas o algoritmos SSH obsoletos.',
  },
};

export interface ChallengeDefinition {
  id: ChallengeId;
  title: string;
  shortLabel: string;
  description: string;
  maxShots?: number;
  targetAssetId?: AssetId;
  minAliveAssets?: number;
  presetConfig: Partial<GameConfig>;
}

export const GUIDED_CHALLENGES: readonly ChallengeDefinition[] = [
  {
    id: 'sql_hunter',
    title: 'Caza del Clúster SQL',
    shortLabel: 'SQL ≤ 14 disp.',
    description:
      'Localiza y derriba el Clúster SQL (4 casillas) en un máximo de 14 disparos usando análisis lógico y Nmap.',
    maxShots: 14,
    targetAssetId: 'sql',
    presetConfig: {
      mode: 'cpu',
      difficulty: 'script_kiddie',
      fireVariant: 'classic',
      extraTurnOnHit: true,
      allowAdjacent: false,
      enableNmap: true,
      enableSocTools: true,
    },
  },
  {
    id: 'no_adjacency',
    title: 'Red Segmentada',
    shortLabel: '5 activos ≤ 40',
    description:
      'Derriba los 5 activos (17 casillas) en máximo 40 disparos aprovechando el margen sin adyacencia tras cada caída.',
    maxShots: 40,
    presetConfig: {
      mode: 'cpu',
      difficulty: 'soc_analyst',
      fireVariant: 'classic',
      extraTurnOnHit: true,
      allowAdjacent: false,
      enableNmap: true,
      enableSocTools: true,
    },
  },
  {
    id: 'salvo_apt',
    title: 'Resistencia Ráfaga',
    shortLabel: 'Salvo vs APT',
    description:
      'Derrota a la IA APT / Red Team en Modo Ráfaga / Salvo manteniendo al menos 2 activos propios en pie.',
    minAliveAssets: 2,
    presetConfig: {
      mode: 'cpu',
      difficulty: 'apt_red_team',
      fireVariant: 'salvo',
      extraTurnOnHit: false,
      allowAdjacent: false,
      enableNmap: true,
      enableSocTools: true,
    },
  },
] as const;

export function getChallengeById(id: ChallengeId | null): ChallengeDefinition | null {
  if (!id) return null;
  return GUIDED_CHALLENGES.find((c) => c.id === id) ?? null;
}

export function buildRealCliCommand(
  kind: 'miss' | 'hit' | 'sunk' | 'nmap' | 'blocked' | 'decoy' | 'firewall' | 'honeypot' | 'ids' | 'ids_alert',
  coord: string,
  portLabel?: string
): string {
  const port = portLabel ? portLabel.split('/')[0] : '443';
  const ipHost = `10.0.${(coord.charCodeAt(0) - 64) % 10 + 1}.${parseInt(coord.slice(1), 10) || 10}`;
  switch (kind) {
    case 'miss':
      return `nc -zv -w 1 ${ipHost} ${port} # timeout / filtered`;
    case 'hit':
      return `nmap -sS -p ${port} ${ipHost} # open (SYN-ACK)`;
    case 'sunk':
      return `ss -tulnp | grep :${port} # 0 listeners (service down)`;
    case 'nmap':
      return `nmap -sn -PE ${ipHost}/30 # 2x2 subnet sweep`;
    case 'blocked':
      return `nft add rule inet filter input ip daddr ${ipHost} drop # ACL`;
    case 'decoy':
      return `cowrie-honeypot --trap ${coord} # decoy hit logged`;
    case 'firewall':
      return `ufw deny in to ${ipHost}/30 comment "ACL 2x2 2T"`;
    case 'honeypot':
      return `docker run -d cowrie/cowrie --listen ${ipHost}`;
    case 'ids':
      return `suricata -i eth0 -c /etc/suricata/suricata.yaml`;
    case 'ids_alert':
      return `suricata: [ALERT] ET SCAN near ${ipHost}:${port}`;
  }
}

export interface GlossaryItem {
  term: string;
  meta: string;
  summary: string;
}

export const GLOSSARY_CLI_ITEMS: GlossaryItem[] = [
  {
    term: 'nmap -sS -p <puerto>',
    meta: 'Escaneo SYN (sigiloso)',
    summary:
      'Envía un paquete TCP SYN sin completar el handshake de 3 vías para saber si un puerto está abierto, cerrado o filtrado.',
  },
  {
    term: 'nmap -sn <subred>/30',
    meta: 'Descubrimiento de hosts',
    summary:
      'Equivalente al escáner Nmap 2×2 del juego: detecta si hay nodos activos en un bloque de red sin atacar servicios.',
  },
  {
    term: 'nc -zv -w 1 <host> <puerto>',
    meta: 'Netcat (sonda TCP)',
    summary:
      'Comprueba conectividad puntual contra un puerto con tiempo de espera corto. Un timeout equivale a agua en la cuadrícula.',
  },
  {
    term: 'ss -tulnp',
    meta: 'Sockets en escucha',
    summary:
      'Lista puertos TCP/UDP abiertos y los procesos asociados en Linux. Útil para confirmar si un servicio cayó o sigue activo.',
  },
  {
    term: 'nft / ufw deny',
    meta: 'Firewall ACL',
    summary:
      'Reglas de filtrado de paquetes que bloquean temporal o permanentemente el tráfico hacia una subred protegida.',
  },
  {
    term: 'suricata (IDS)',
    meta: 'Detección de intrusiones',
    summary:
      'Analiza el tráfico en tiempo real y dispara alertas tempranas cuando detecta barridos o sondas cerca de activos críticos.',
  },
];

export const GLOSSARY_KILL_CHAIN: GlossaryItem[] = [
  {
    term: '1. Reconocimiento',
    meta: 'Fase activa/pasiva',
    summary:
      'En PORTSCAN equivale a usar Nmap 2×2 y probar casillas en patrón de paridad para mapear dónde viven los servicios.',
  },
  {
    term: '2. Enumeración de puertos',
    meta: 'Escaneo focalizado',
    summary:
      'Al obtener un primer impacto (puerto abierto), la IA Analista SOC inspecciona las 4 casillas ortogonales para perfilar el activo.',
  },
  {
    term: '3. Explotación dirigida',
    meta: 'Bloqueo de eje',
    summary:
      'Se concentra el ataque sobre el eje detectado hasta comprometer por completo el servicio (hundirlo).',
  },
  {
    term: '4. Contención y defensa',
    meta: 'Blue Team',
    summary:
      'Firewall ACL bloquea zonas críticas, Honeypot desvía al atacante sin daño y el IDS alerta de escaneos cercanos.',
  },
];

export const GLOSSARY_DEFENSES: GlossaryItem[] = [
  {
    term: 'Segmentación sin adyacencia',
    meta: 'Aislamiento lateral',
    summary:
      'Separar servicios impide que un atacante que compromete un nodo avance directamente al contiguo.',
  },
  {
    term: 'Mínimo privilegio y MFA',
    meta: 'Control de acceso',
    summary:
      'Reducir puertos abiertos y exigir autenticación multifactor bloquea ataques automatizados sobre SSH y VPN.',
  },
  {
    term: 'Defensa en profundidad',
    meta: 'Capas superpuestas',
    summary:
      'Combinar WAF, ACL temporal, Honeypot e IDS evita depender de un único control de seguridad.',
  },
  {
    term: 'Paridad y mapa de densidad',
    meta: 'Pensamiento analítico',
    summary:
      'Un activo de tamaño ≥ 2 siempre ocupa al menos una casilla clara y una oscura. Calcular dónde caben los activos restantes acelera la detección.',
  },
];

/** Average expected shots for random search without replacement to hit 17/100 cells is ~95.2 */
export const RANDOM_BASELINE_SHOTS = 95;

export interface AfterActionReportData {
  winnerLabel: string;
  modeLabel: string;
  difficultyLabel: string;
  variantLabel: string;
  shotsFired: number;
  hits: number;
  misses: number;
  accuracy: number;
  bestStreak: number;
  turns: number;
  efficiencyVsRandomPct: number;
  toolsSummary: {
    nmapUsed: boolean;
    nmapFound: number;
    firewallBlocked: number;
    decoysTriggered: number;
    idsAlerts: number;
  };
  recommendations: string[];
  markdown: string;
}

export function computeAfterActionReport(params: {
  config: GameConfig;
  winner: PlayerId;
  turn: number;
  players: Record<PlayerId, PlayerState>;
}): AfterActionReportData {
  const { config, winner, turn, players } = params;
  const p1 = players.p1;
  const p2 = players.p2;
  const s = p1.stats;
  const accuracy = s.shotsFired > 0 ? Math.round((s.hits / s.shotsFired) * 100) : 0;

  // Efficiency comparing player's shot count to ~95 random shots (normalized if player didn't reach 17 hits)
  const effectiveShots =
    s.hits > 0 ? Math.round((s.shotsFired / s.hits) * 17) : RANDOM_BASELINE_SHOTS;
  const efficiencyVsRandomPct = Math.round(
    ((RANDOM_BASELINE_SHOTS - effectiveShots) / RANDOM_BASELINE_SHOTS) * 100
  );

  const recommendations: string[] = [];
  if (config.enableNmap && !s.nmapUsed) {
    recommendations.push(
      'Usa Nmap 2×2 al inicio para descartar o confirmar sectores de 4 casillas sin consumir turnos de impacto.'
    );
  }
  if (config.enableSocTools && !s.firewallUsed) {
    recommendations.push(
      'Activa Firewall ACL sobre tu Datacenter Core o Clúster SQL cuando el rival logre un impacto cercano.'
    );
  }
  if (config.enableSocTools && !s.honeypotUsed) {
    recommendations.push(
      'Despliega un Honeypot en un cuadrante central para distraer escaneos y frenar rachas del atacante.'
    );
  }
  if (accuracy < 28) {
    recommendations.push(
      'Activa el Mapa de calor IA en partidas de práctica: aplicar paridad de ajedrez reduce drásticamente los tiros en agua.'
    );
  } else {
    recommendations.push(
      'Buen nivel de precisión: recuerda descartar las 8 casillas alrededor de activos caídos cuando la adyacencia está desactivada.'
    );
  }
  if (p1.stats.blockedByFirewall > 0 || p1.stats.decoysTriggeredByEnemy > 0) {
    recommendations.push(
      'Tus controles activos de Blue Team interceptaron tráfico enemigo real: prioriza defender activos de 4–5 casillas.'
    );
  }

  const diffLabels: Record<AiDifficulty, string> = {
    script_kiddie: 'Script Kiddie (Fácil)',
    soc_analyst: 'Analista SOC (Media)',
    apt_red_team: 'APT / Red Team (Difícil)',
  };
  const variantLabels: Record<FireVariant, string> = {
    classic: config.extraTurnOnHit ? 'Clásico (turno extra)' : 'Clásico',
    salvo: 'Ráfaga / Salvo',
  };

  const winnerLabel = players[winner].label;
  const modeLabel = config.mode === 'cpu' ? '1 Jugador vs CPU' : '2 Jugadores Local';
  const difficultyLabel = config.mode === 'cpu' ? diffLabels[config.difficulty] : 'Humano';
  const variantLabel = variantLabels[config.fireVariant];

  const toolsSummary = {
    nmapUsed: s.nmapUsed,
    nmapFound: s.nmapTargetsFound,
    firewallBlocked: p1.stats.blockedByFirewall,
    decoysTriggered: p1.stats.decoysTriggeredByEnemy,
    idsAlerts: p1.stats.idsAlerts,
  };

  const markdown = [
    `# Informe Post-Incidente — PORTSCAN: Guerra de Redes`,
    ``,
    `- **Resultado**: Ganador ${winnerLabel}`,
    `- **Modo**: ${modeLabel} (${difficultyLabel})`,
    `- **Variante**: ${variantLabel}`,
    `- **Turnos jugados**: ${turn}`,
    ``,
    `## Métricas de Operación (${p1.label})`,
    `- **Disparos totales**: ${s.shotsFired}`,
    `- **Impactos / Fallos**: ${s.hits} / ${s.misses}`,
    `- **Precisión**: ${accuracy}%`,
    `- **Mejor racha**: ${s.bestStreak}`,
    `- **Eficiencia frente a azar**: ${efficiencyVsRandomPct >= 0 ? '+' : ''}${efficiencyVsRandomPct}%`,
    `- **Activos enemigos derribados**: ${s.sunkAssets}/5`,
    ``,
    `## Cobertura de Herramientas SOC`,
    `- **Nmap 2×2**: ${toolsSummary.nmapUsed ? `Usado (${toolsSummary.nmapFound} nodos detectados)` : 'No usado'}`,
    `- **Firewall ACL**: ${toolsSummary.firewallBlocked} disparo(s) bloqueado(s)`,
    `- **Honeypot**: ${toolsSummary.decoysTriggered} trampa(s) activada(s)`,
    `- **IDS Alert**: ${toolsSummary.idsAlerts} alerta(s) temprana(s)`,
    ``,
    `## Comparativa`,
    `| Operador | Precisión | Disparos | Racha | En pie |`,
    `| --- | :---: | :---: | :---: | :---: |`,
    `| ${p1.label} | ${accuracy}% | ${p1.stats.shotsFired} | ${p1.stats.bestStreak} | ${p1.assets.filter((a) => !a.sunk).length}/5 |`,
    `| ${p2.label} | ${p2.stats.shotsFired > 0 ? Math.round((p2.stats.hits / p2.stats.shotsFired) * 100) : 0}% | ${p2.stats.shotsFired} | ${p2.stats.bestStreak} | ${p2.assets.filter((a) => !a.sunk).length}/5 |`,
    ``,
    `## Recomendaciones de Defensa y Táctica`,
    ...recommendations.slice(0, 4).map((r) => `- ${r}`),
  ].join('\n');

  return {
    winnerLabel,
    modeLabel,
    difficultyLabel,
    variantLabel,
    shotsFired: s.shotsFired,
    hits: s.hits,
    misses: s.misses,
    accuracy,
    bestStreak: s.bestStreak,
    turns: turn,
    efficiencyVsRandomPct,
    toolsSummary,
    recommendations: recommendations.slice(0, 4),
    markdown,
  };
}
