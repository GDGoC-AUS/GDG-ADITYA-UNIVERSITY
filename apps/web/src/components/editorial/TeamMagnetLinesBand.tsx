'use client';

import React, { useEffect, useState } from 'react';
import MagnetLines from '@/components/react-bits/MagnetLines';

const NODES = [
  { x: 110, y: 120, r: 5.5, c: '#4285F4', d: '0s' },
  { x: 260, y: 240, r: 4.5, c: '#34A853', d: '0.6s' },
  { x: 420, y: 95, r: 5, c: '#FBBC04', d: '1.1s' },
  { x: 560, y: 290, r: 6, c: '#4285F4', d: '0.3s' },
  { x: 740, y: 150, r: 4.5, c: '#34A853', d: '1.5s' },
  { x: 920, y: 80, r: 5, c: '#EA4335', d: '0.9s' },
  { x: 1080, y: 230, r: 6, c: '#4285F4', d: '1.8s' },
  { x: 1260, y: 130, r: 4.5, c: '#34A853', d: '0.4s' },
  { x: 1360, y: 310, r: 5, c: '#FBBC04', d: '1.3s' },
  { x: 180, y: 470, r: 5.5, c: '#34A853', d: '0.8s' },
  { x: 390, y: 540, r: 4.5, c: '#4285F4', d: '1.7s' },
  { x: 640, y: 460, r: 5.5, c: '#FBBC04', d: '0.2s' },
  { x: 860, y: 520, r: 5, c: '#4285F4', d: '1.2s' },
  { x: 1120, y: 480, r: 5.5, c: '#34A853', d: '0.5s' },
  { x: 1320, y: 560, r: 4.5, c: '#EA4335', d: '1.6s' },
  { x: 280, y: 740, r: 5, c: '#4285F4', d: '1.0s' },
  { x: 540, y: 790, r: 5.5, c: '#34A853', d: '0.1s' },
  { x: 820, y: 720, r: 4.5, c: '#FBBC04', d: '1.4s' },
  { x: 1040, y: 780, r: 5, c: '#4285F4', d: '0.7s' },
  { x: 1270, y: 740, r: 4.5, c: '#34A853', d: '1.9s' }
] as const;

const EDGES: Array<[number, number, string, boolean]> = [
  [0, 1, '#4285F4', true],
  [0, 2, '#34A853', false],
  [1, 2, '#4285F4', false],
  [1, 3, '#34A853', true],
  [2, 4, '#4285F4', false],
  [3, 4, '#4285F4', true],
  [4, 5, '#34A853', false],
  [4, 6, '#4285F4', true],
  [5, 6, '#EA4335', false],
  [6, 7, '#34A853', true],
  [7, 8, '#FBBC04', false],
  [1, 9, '#34A853', false],
  [9, 10, '#4285F4', true],
  [3, 10, '#4285F4', false],
  [3, 11, '#34A853', true],
  [10, 11, '#FBBC04', false],
  [11, 12, '#4285F4', true],
  [4, 12, '#34A853', false],
  [6, 13, '#4285F4', true],
  [12, 13, '#34A853', false],
  [8, 14, '#EA4335', false],
  [13, 14, '#34A853', true],
  [9, 15, '#4285F4', false],
  [10, 15, '#34A853', true],
  [15, 16, '#4285F4', false],
  [11, 16, '#34A853', false],
  [12, 17, '#FBBC04', true],
  [16, 17, '#4285F4', false],
  [17, 18, '#34A853', true],
  [13, 18, '#4285F4', false],
  [18, 19, '#34A853', false],
  [14, 19, '#4285F4', true]
];

/**
 * Full-page Connected-Community Constellation + React Bits MagnetLines background for /team.
 */
export function TeamMagnetLinesBand() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReduced(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  return (
    <div aria-hidden="true" className="team-constellation">
      <div className="team-constellation__wash" />

      {!reduced ? (
        <div className="absolute inset-0 opacity-28">
          <MagnetLines
            rows={10}
            columns={14}
            containerSize="100%"
            lineColor="#4285F4"
            accentColor="#34A853"
            lineWidth="2px"
            lineHeight="24px"
            baseAngle={-12}
          />
        </div>
      ) : null}

      <svg
        className="team-constellation__orbits"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <ellipse
          cx="720"
          cy="420"
          rx="580"
          ry="290"
          stroke="#4285F4"
          strokeOpacity="0.34"
          strokeWidth="1.4"
          strokeDasharray="6 10"
          className="constellation-orbit constellation-orbit--a"
        />
        <ellipse
          cx="720"
          cy="420"
          rx="420"
          ry="420"
          stroke="#34A853"
          strokeOpacity="0.28"
          strokeWidth="1.2"
          strokeDasharray="4 14"
          className="constellation-orbit constellation-orbit--b"
        />
      </svg>

      <svg
        className="team-constellation__mesh"
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        {EDGES.map(([a, b, color, animated], idx) => {
          const n1 = NODES[a];
          const n2 = NODES[b];
          return (
            <g key={idx}>
              <line
                x1={n1.x}
                y1={n1.y}
                x2={n2.x}
                y2={n2.y}
                stroke={color}
                strokeOpacity="0.38"
                strokeWidth="1.4"
              />
              {animated ? (
                <line
                  x1={n1.x}
                  y1={n1.y}
                  x2={n2.x}
                  y2={n2.y}
                  stroke={color}
                  strokeOpacity="0.95"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  className="constellation-pulse"
                  style={{ animationDelay: `${(idx * 0.35) % 4}s` }}
                />
              ) : null}
            </g>
          );
        })}

        {NODES.map((n, idx) => (
          <g key={idx} className="constellation-node" style={{ animationDelay: n.d }}>
            <circle cx={n.x} cy={n.y} r={n.r + 8} fill={n.c} fillOpacity="0.18" />
            <circle cx={n.x} cy={n.y} r={n.r} fill={n.c} />
            <circle cx={n.x} cy={n.y} r={Math.max(2, n.r * 0.4)} fill="#ffffff" />
          </g>
        ))}
      </svg>
    </div>
  );
}
