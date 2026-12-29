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

/** turn_result: quien ha disparado ve el resultado antes de pasar el dispositivo */
export type GamePhase = 'placement' | 'handoff_placement' | 'playing' | 'turn_result' | 'handoff_turn' | 'gameover';

export interface AssetDefinition {
  id: AssetId;
  name: string;
  size: number;
  portLabel: string;
}

export const NETWORK_ASSETS: readonly AssetDefinition[] = [
  {
    id: 'datacenter',
    name: 'Centro de datos',
    size: 5,
    portLabel: '443/HTTPS',
  },
  {
    id: 'sql',
    name: 'Clúster SQL',
    size: 4,
    portLabel: '5432/PGSQL',
  },
  {
    id: 'firewall',
    name: 'Cortafuegos',
    size: 3,
    portLabel: '8443/ADMIN',
  },
  {
    id: 'proxy',
    name: 'Servidor VPN',
    size: 3,
    portLabel: '51820/WG',
  },
  {
    id: 'ssh',
    name: 'Bastión SSH',
    size: 2,
    portLabel: '22/SSH',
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
  remainingTurns: number; // turnos completos del rival que quedan
}

export interface DecoyTrap {
  row: number;
  col: number;
  triggered: boolean;
}

export interface IdsStatus {
  active: boolean;
  /** Activo junto al que ha disparado el rival en su último turno */
  alertAssetId: AssetId | null;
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
  id: number;
  turn: number;
  actor: string;
  text: string;
  command?: string;
  kind: LogEntryKind;
  /** Si se indica, solo esa persona puede leer la línea mientras dura la partida */
  visibleTo?: PlayerId;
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

export type ChallengeOutcome = 'won' | 'failed';

export interface GameState {
  version: 3;
  config: GameConfig;
  phase: GamePhase;
  turn: number;
  activePlayer: PlayerId;
  placementPlayer: PlayerId;
  players: Record<PlayerId, PlayerState>;
  logs: ConsoleLogEntry[];
  nextLogId: number;
  winner: PlayerId | null;
  challengeOutcome: ChallengeOutcome | null;
  /** Resultado de los últimos disparos de cada parte */
  lastOutcomes: Partial<Record<PlayerId, ShotOutcome[]>>;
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

export const AI_DIFFICULTY_META: Record<AiDifficulty, { label: string; shortLabel: string; description: string }> = {
  script_kiddie: { label: 'Aprendiz', shortLabel: 'Fácil', description: 'Dispara al azar, sin repetir casilla.' },
  soc_analyst: { label: 'Analista', shortLabel: 'Media', description: 'Busca en damero y, al acertar, sigue la línea.' },
  apt_red_team: { label: 'Equipo rojo', shortLabel: 'Difícil', description: 'Calcula en qué casilla es más probable que haya algo.' },
};

export const STORAGE_KEY_SAVE = 'ghostpuertos_save_v1';
export const STORAGE_KEY_MUTE = 'ghostpuertos_muted_v1';
export const STORAGE_KEY_AUTO_INTEL = 'ghostpuertos_auto_intel_v1';
export const STORAGE_KEY_SHOW_CLI = 'ghostpuertos_show_cli_v1';
