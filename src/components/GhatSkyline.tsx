/** Evening silhouette of ghats, temple spires and boats on the river. Decorative. */
export function GhatSkyline({ className = "" }: { className?: string }) {
  const diyas = [140, 260, 420, 610, 780, 930, 1090, 1260, 1370];
  return (
    <svg viewBox="0 0 1440 420" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden>
      <defs>
        <radialGradient id="sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff1c1" />
          <stop offset="55%" stopColor="#f9c74f" />
          <stop offset="100%" stopColor="#f4a300" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="river" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#7a2a3f" />
          <stop offset="100%" stopColor="#2a1736" />
        </linearGradient>
      </defs>

      <circle cx="1010" cy="250" r="150" fill="url(#sun)" />
      <circle cx="1010" cy="250" r="62" fill="#fff1c1" opacity="0.95" />

      {/* far temples */}
      <path
        fill="#5a2440"
        opacity="0.75"
        d="M0 300 L0 250 L60 250 L60 220 L90 190 L120 220 L120 250 L210 250 L230 205 L250 165 L270 205 L290 250 L380 250 L380 230 L440 230 L440 250 L520 250 L545 190 L560 140 L575 190 L600 250 L700 250 L700 225 L760 225 L760 250 L860 250 L880 210 L900 175 L920 210 L940 250 L1120 250 L1120 232 L1180 232 L1180 250 L1260 250 L1285 200 L1300 160 L1315 200 L1340 250 L1440 250 L1440 300 Z"
      />
      {/* near ghats with spires */}
      <path
        fill="#3a1a38"
        d="M0 320 L0 270 L40 270 L40 240 L70 240 L85 200 L100 240 L130 240 L130 270 L250 270 L250 230 L280 230 L300 175 L310 150 L320 175 L340 230 L370 230 L370 270 L470 270 L470 245 L500 220 L530 245 L530 270 L640 270 L640 235 L665 235 L690 165 L700 125 L710 165 L735 235 L760 235 L760 270 L900 270 L900 240 L960 240 L960 270 L1060 270 L1060 228 L1085 228 L1105 180 L1115 155 L1125 180 L1145 228 L1170 228 L1170 270 L1290 270 L1290 245 L1320 220 L1350 245 L1350 270 L1440 270 L1440 320 Z"
      />
      {/* flags on spires */}
      {[310, 700, 1115].map((x) => (
        <g key={x}>
          <line x1={x} y1={x === 700 ? 125 : x === 310 ? 150 : 155} x2={x} y2={(x === 700 ? 125 : x === 310 ? 150 : 155) - 28} stroke="#3a1a38" strokeWidth="2" />
          <path d={`M${x} ${(x === 700 ? 97 : x === 310 ? 122 : 127)} l22 6 l-22 6 z`} fill="#e8731a" />
        </g>
      ))}
      {/* steps */}
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x="0" y={312 + i * 8} width="1440" height="5" fill="#2f1530" opacity={0.9 - i * 0.15} />
      ))}
      {/* river */}
      <rect x="0" y="344" width="1440" height="76" fill="url(#river)" />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={950 - i * 18} y={352 + i * 12} width={120 + i * 36} height="3" rx="1.5" fill="#f9c74f" opacity={0.55 - i * 0.09} />
      ))}
      {/* boats */}
      {[
        [220, 372],
        [560, 392],
        [1240, 380],
      ].map(([x, y]) => (
        <g key={x}>
          <path d={`M${x - 46} ${y} q46 16 92 0 l-10 10 h-72 z`} fill="#1d0f22" />
          <line x1={x} y1={y} x2={x} y2={y - 26} stroke="#1d0f22" strokeWidth="2" />
          <circle cx={x + 28} cy={y - 4} r="3" fill="#f9c74f" />
        </g>
      ))}
      {/* diyas along the ghat */}
      {diyas.map((x, i) => (
        <circle key={x} className="flicker" style={{ animationDelay: `${i * 0.3}s` }} cx={x} cy="309" r="2.6" fill="#f9c74f" />
      ))}
    </svg>
  );
}
