export const GRID_SIZE = 10;
export const ROW_LABELS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;
export const COL_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'] as const;

export type AssetId = 'datacenter' | 'sql' | 'firewall' | 'proxy' | 'ssh';
export type Orientation = 'H' | 'V';
export type GameMode = 'cpu' | 'pvp';
export type AiDifficulty = 'script_kiddie' | 'soc_analyst' | 'apt_red_team';
export type FireVariant = 'classic' | 'salvo';
export type PlayerId = 'p1' | 'p2';
export type CellState = 'empty' | 'miss' | 'hit' | 'sunk' | 'decoy';
export type ChallengeId = 'sql_hunter' | 'no_adjacency' | 'salvo_apt';
export type TacticalToolMode = 'none' | 'nmap' | 'honeypot' | 'firewall';

export type GamePhase =
  | 'title'
  | 'placement'
  | 'handoff_placement'
  | 'playing'
  | 'handoff_turn'
  | 'gameover';

export interface AssetDefinition {
  id: AssetId;
  name: string;
  classicName: string;
  size: number;
  portLabel: string;
  shortCode: string;
  description: string;
}

export const NETWORK_ASSETS: readonly AssetDefinition[] = [
  {
    id: 'datacenter',
    name: 'Datacenter Core',
    classicName: 'Portaaviones',
    size: 5,
    portLabel: '443/HTTPS',
    shortCode: 'DC-CORE',
    description: 'Clúster principal de cómputo y enrutamiento troncal.',
  },
  {
    id: 'sql',
    name: 'Clúster SQL',
    classicName: 'Acorazado',
    size: 4,
    portLabel: '5432/PGSQL',
    shortCode: 'SQL-HA',
    description: 'Base de datos relacional crítica de alta disponibilidad.',
  },
  {
    id: 'firewall',
    name: 'Firewall Perimetral',
    classicName: 'Crucero',
    size: 3,
    portLabel: '8443/WAF',
    shortCode: 'FW-EDGE',
    description: 'Barrera de inspección profunda y filtrado de paquetes.',
  },
  {
    id: 'proxy',
    name: 'Nodo Proxy / VPN',
    classicName: 'Submarino',
    size: 3,
    portLabel: '51820/WG',
    shortCode: 'VPN-TUN',
    description: 'Túnel cifrado sigiloso para tráfico interno.',
  },
  {
    id: 'ssh',
    name: 'Bastión SSH',
    classicName: 'Destructor',
    size: 2,
    portLabel: '22/SSH',
    shortCode: 'SSH-JMP',
    description: 'Punto de salto seguro para administración remota.',
  },
] as const;

export const TOTAL_ASSET_CELLS = NETWORK_ASSETS.reduce((sum, a) => sum + a.size, 0);

export interface Coordinate {
  row: number;
  col: number;
}

export interface PlacedAsset {
  assetId: AssetId;
  row: number;
  col: number;
  orientation: Orientation;
  size: number;
  hits: number;
  sunk: boolean;
}

export interface NmapScanResult {
  id: string;
  row: number; // top-left row (0..8)
  col: number; // top-left col (0..8)
  detectedCells: number;
  turn: number;
}

export interface FirewallZone {
  row: number; // top-left row (0..8)
  col: number; // top-left col (0..8)
  remainingTurns: number; // decrements after each opponent firing turn
}

export interface DecoyTrap {
  row: number;
  col: number;
  triggered: boolean;
}

export interface IdsStatus {
  active: boolean;
  alertsTriggered: number;
}

export interface PlayerStats {
  shotsFired: number;
  hits: number;
  misses: number;
  currentStreak: number;
  bestStreak: number;
  sunkAssets: number;
  nmapUsed: boolean;
  honeypotUsed: boolean;
  firewallUsed: boolean;
  idsUsed: boolean;
  blockedByFirewall: number;
  decoysTriggeredByEnemy: number;
  idsAlerts: number;
  nmapTargetsFound: number;
}

export interface PlayerState {
  id: PlayerId;
  label: string;
  assets: PlacedAsset[];
  /** Shots received BY this player (indexed as `${row},${col}`). */
  incomingShots: Record<string, Exclude<CellState, 'empty'>>;
  /** Nmap scans performed BY this player on opponent's grid. */
  nmapScans: NmapScanResult[];
  /** Defensive 2x2 Firewall ACL zone protecting this player's own grid. */
  firewallZone: FirewallZone | null;
  /** Defensive Honeypot decoy cell placed on this player's own grid. */
  honeypot: DecoyTrap | null;
  /** Passive IDS early-warning sensor protecting this player's own grid. */
  ids: IdsStatus;
  stats: PlayerStats;
}

export interface GameConfig {
  mode: GameMode;
  difficulty: AiDifficulty;
  fireVariant: FireVariant;
  extraTurnOnHit: boolean;
  allowAdjacent: boolean;
  enableNmap: boolean;
  enableSocTools: boolean;
  challengeId: ChallengeId | null;
}

export type LogEntryKind = 'hit' | 'miss' | 'sunk' | 'nmap' | 'system' | 'turn' | 'defense' | 'alert';

export interface ConsoleLogEntry {
  id: string;
  turn: number;
  actor: string;
  text: string;
  command?: string;
  kind: LogEntryKind;
  timestamp: number;
}

export interface ShotOutcome {
  row: number;
  col: number;
  coordLabel: string;
  result: 'miss' | 'hit' | 'sunk' | 'blocked' | 'decoy';
  assetId?: AssetId;
  assetName?: string;
  portLabel?: string;
  sunkCells?: Coordinate[];
  idsAlertAsset?: { assetId: AssetId; assetName: string; portLabel: string };
}

export interface SavedGameState {
  version: number;
  config: GameConfig;
  phase: GamePhase;
  turn: number;
  activePlayer: PlayerId;
  placementPlayer: PlayerId;
  nextTurnPlayer: PlayerId;
  handoffMessage: string;
  handoffSubtext: string;
  players: Record<PlayerId, PlayerState>;
  logs: ConsoleLogEntry[];
  winner: PlayerId | null;
  lastShotBy: Partial<Record<PlayerId, Coordinate>>;
  challengeOutcome?: 'won' | 'failed' | null;
  savedAt: number;
}

export const DEFAULT_CONFIG: GameConfig = {
  mode: 'cpu',
  difficulty: 'soc_analyst',
  fireVariant: 'classic',
  extraTurnOnHit: true,
  allowAdjacent: false,
  enableNmap: true,
  enableSocTools: true,
  challengeId: null,
};

export const AI_DIFFICULTY_META: Record<
  AiDifficulty,
  { label: string; shortLabel: string; description: string }
> = {
  script_kiddie: {
    label: 'Script Kiddie',
    shortLabel: 'Fácil',
    description: 'Escaneos aleatorios sin repetir casilla.',
  },
  soc_analyst: {
    label: 'Analista SOC',
    shortLabel: 'Media',
    description: 'Caza y destrucción con paridad de ajedrez y bloqueo de eje.',
  },
  apt_red_team: {
    label: 'APT / Red Team',
    shortLabel: 'Difícil',
    description: 'Mapa de densidad probabilística en tiempo real + caza dirigida.',
  },
};

export const STORAGE_KEY_SAVE = 'portscan_saved_game_v2';
export const STORAGE_KEY_MUTE = 'portscan_muted_v1';
export const STORAGE_KEY_AUTO_INTEL = 'portscan_auto_intel_v1';
export const STORAGE_KEY_SHOW_CLI = 'portscan_show_cli_v1';
