import React from 'react';
import { AssetId, Orientation } from '../game/types';

interface NetworkAssetSvgProps {
  assetId: AssetId;
  size: number;
  orientation?: Orientation;
  sunk?: boolean;
  revealed?: boolean;
  className?: string;
}

/**
 * Crisp top-down SVG silhouettes representing the 5 cyber infrastructure assets
 * (scaled natively in a horizontal `size*100 x 100` coordinate space, rotated cleanly when vertical).
 */
export const NetworkAssetSvg: React.FC<NetworkAssetSvgProps> = ({
  assetId,
  size,
  orientation = 'H',
  sunk = false,
  revealed = false,
  className = '',
}) => {
  const hullFill = sunk ? '#3b1114' : revealed ? '#1e293b' : '#10243a';
  const hullStroke = sunk ? '#f97316' : revealed ? '#94a3b8' : '#38bdf8';
  const accent = sunk ? '#ef4444' : revealed ? '#f59e0b' : '#22d3ee';
  const deckFill = sunk ? '#270b0e' : revealed ? '#0f172a' : '#0a1828';
  const w = size * 100;
  const h = 100;

  const renderShape = () => {
    switch (assetId) {
      case 'datacenter':
        // 5-cell Core Datacenter (Carrier silhouette with server blades & fiber trunk)
        return (
          <g>
            <path
              d="M20,22 L420,16 L482,30 L482,70 L420,84 L20,78 L10,64 L10,36 Z"
              fill={hullFill}
              stroke={hullStroke}
              strokeWidth="3.5"
            />
            <rect x="28" y="29" width="388" height="42" rx="4" fill={deckFill} stroke={hullStroke} strokeOpacity="0.4" strokeWidth="1.5" />
            {/* 4 Server rack blades */}
            {[46, 134, 222, 310].map((x) => (
              <g key={x}>
                <rect x={x} y="35" width="74" height="30" rx="2" fill="#0d2236" stroke={accent} strokeOpacity="0.55" strokeWidth="1.5" />
                <line x1={x + 12} y1="43" x2={x + 62} y2="43" stroke={accent} strokeWidth="2.5" strokeOpacity="0.7" />
                <line x1={x + 12} y1="51" x2={x + 48} y2="51" stroke={hullStroke} strokeWidth="2" strokeOpacity="0.5" />
                <line x1={x + 12} y1="58" x2={x + 56} y2="58" stroke={hullStroke} strokeWidth="1.5" strokeOpacity="0.35" />
              </g>
            ))}
            {/* Fiber uplink bridge */}
            <circle cx="442" cy="50" r="14" fill="#0a1828" stroke={accent} strokeWidth="2.5" />
            <circle cx="442" cy="50" r="5" fill={accent} />
            {/* Subtle alignment centerline */}
            <line x1="20" y1="50" x2="424" y2="50" stroke={accent} strokeOpacity="0.2" strokeDasharray="6 6" strokeWidth="1.5" />
          </g>
        );

      case 'sql':
        // 4-cell SQL Cluster (Battleship hull with twin cylindrical DB storage nodes)
        return (
          <g>
            <path
              d="M18,28 L334,20 L386,50 L334,80 L18,72 L12,50 Z"
              fill={hullFill}
              stroke={hullStroke}
              strokeWidth="3.5"
            />
            <rect x="34" y="33" width="286" height="34" rx="5" fill={deckFill} stroke={hullStroke} strokeOpacity="0.4" strokeWidth="1.5" />
            {/* Primary / Replica cylinders */}
            {[90, 180, 270].map((cx) => (
              <g key={cx}>
                <rect x={cx - 28} y="37" width="56" height="26" rx="10" fill="#0c2135" stroke={accent} strokeWidth="2" strokeOpacity="0.8" />
                <ellipse cx={cx} cy="45" rx="19" ry="4" fill="none" stroke={accent} strokeWidth="1.6" strokeOpacity="0.8" />
                <line x1={cx - 19} y1="53" x2={cx + 19} y2="53" stroke={hullStroke} strokeWidth="1.6" strokeOpacity="0.55" />
              </g>
            ))}
            {/* Replication link */}
            <line x1="118" y1="50" x2="152" y2="50" stroke={accent} strokeWidth="2.5" />
            <line x1="208" y1="50" x2="242" y2="50" stroke={accent} strokeWidth="2.5" />
            <polygon points="338,50 358,42 358,58" fill={accent} fillOpacity="0.85" />
          </g>
        );

      case 'firewall':
        // 3-cell Perimeter Firewall (Armored cruiser with layered hexagonal shield walls)
        return (
          <g>
            <path
              d="M16,28 L236,18 L286,50 L236,82 L16,72 L12,50 Z"
              fill={hullFill}
              stroke={hullStroke}
              strokeWidth="3.5"
            />
            {/* Brick/WAF filter pattern */}
            <rect x="32" y="34" width="194" height="32" rx="3" fill={deckFill} stroke={hullStroke} strokeOpacity="0.45" strokeWidth="1.5" />
            {[50, 96, 142, 188].map((x) => (
              <line key={x} x1={x} y1="34" x2={x} y2="66" stroke={accent} strokeWidth="2" strokeOpacity="0.6" />
            ))}
            <line x1="32" y1="50" x2="226" y2="50" stroke={accent} strokeWidth="1.8" strokeOpacity="0.55" />
            {/* Front shield chevron */}
            <path d="M236,28 L268,50 L236,72 L248,50 Z" fill={accent} fillOpacity="0.9" />
            {/* Central inspection core */}
            <polygon points="119,36 135,50 119,64 103,50" fill="#0d2236" stroke={accent} strokeWidth="2.2" />
          </g>
        );

      case 'proxy':
        // 3-cell Proxy / VPN Node (Stealth submarine/capsule with encrypted tunnel rings)
        return (
          <g>
            <rect x="14" y="24" width="272" height="52" rx="26" fill={hullFill} stroke={hullStroke} strokeWidth="3.5" />
            <rect x="32" y="35" width="236" height="30" rx="15" fill={deckFill} stroke={hullStroke} strokeOpacity="0.4" strokeWidth="1.5" />
            {/* Tunnel encryption rings */}
            {[86, 150, 214].map((cx) => (
              <g key={cx}>
                <circle cx={cx} cy="50" r="14" fill="none" stroke={accent} strokeWidth="2" strokeDasharray="5 3" strokeOpacity="0.85" />
                <circle cx={cx} cy="50" r="5.5" fill={accent} fillOpacity="0.8" />
              </g>
            ))}
            <line x1="56" y1="50" x2="244" y2="50" stroke={hullStroke} strokeWidth="1.8" strokeOpacity="0.4" />
          </g>
        );

      case 'ssh':
        // 2-cell SSH Bastion (Fast destroyer/jump host with terminal chevrons)
        return (
          <g>
            <path
              d="M16,28 L142,22 L188,50 L142,78 L16,72 L12,50 Z"
              fill={hullFill}
              stroke={hullStroke}
              strokeWidth="3.5"
            />
            <rect x="28" y="34" width="106" height="32" rx="3" fill={deckFill} stroke={hullStroke} strokeOpacity="0.4" strokeWidth="1.5" />
            {/* Terminal prompt chevron >_ */}
            <path d="M48,41 L64,50 L48,59" fill="none" stroke={accent} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="72" y1="59" x2="94" y2="59" stroke={accent} strokeWidth="4" strokeLinecap="round" />
            <circle cx="118" cy="50" r="6" fill={accent} />
            <polygon points="148,50 166,42 166,58" fill={accent} fillOpacity="0.8" />
          </g>
        );
    }
  };

  if (orientation === 'H') {
    return (
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className={`w-full h-full pointer-events-none select-none ${className}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {renderShape()}
      </svg>
    );
  }

  // Rotate around center cleanly for vertical ships
  return (
    <svg
      viewBox={`0 0 ${h} ${w}`}
      className={`w-full h-full pointer-events-none select-none ${className}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <g transform={`translate(${h / 2} ${w / 2}) rotate(90) translate(${-w / 2} ${-h / 2})`}>
        {renderShape()}
      </g>
    </svg>
  );
};

/** Small skull / broken-lock icon for sunk services */
export const SunkIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M7 11V8a5 5 0 0 1 9.33-2.5"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <rect
      x="5"
      y="11"
      width="14"
      height="10"
      rx="2"
      fill="currentColor"
      fillOpacity="0.22"
      stroke="currentColor"
      strokeWidth="2"
    />
    <path d="M9.5 14.5l5 3M14.5 14.5l-5 3" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
  </svg>
);

/** Bespoke inline SVG title emblem for PORTSCAN */
export const PortscanLogoMark: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => (
  <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="3" width="42" height="42" rx="6" fill="#071322" stroke="#22d3ee" strokeWidth="2" />
    <circle cx="24" cy="24" r="14" stroke="#1e3a5f" strokeWidth="1.6" />
    <circle cx="24" cy="24" r="8" stroke="#22d3ee" strokeOpacity="0.55" strokeWidth="1.4" />
    <line x1="24" y1="7" x2="24" y2="41" stroke="#1e3a5f" strokeWidth="1.2" />
    <line x1="7" y1="24" x2="41" y2="24" stroke="#1e3a5f" strokeWidth="1.2" />
    <path d="M24 24 L36 14 A14 14 0 0 1 38 24 Z" fill="#22d3ee" fillOpacity="0.28" />
    <line x1="24" y1="24" x2="36" y2="14" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" />
    <circle cx="31" cy="18" r="2.6" fill="#ef4444" />
    <circle cx="24" cy="24" r="2.2" fill="#e2e8f0" />
  </svg>
);
