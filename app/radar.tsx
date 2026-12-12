export function Radar() {
  return (
    <svg viewBox="0 0 520 300" className="radar" aria-hidden="true">
      <defs>
        <pattern id="dots" width="11" height="11" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#a4eccc" opacity=".32" />
        </pattern>
        <linearGradient id="beam">
          <stop stopColor="#b5ff8b" stopOpacity="0" />
          <stop offset="1" stopColor="#96ffad" stopOpacity=".42" />
        </linearGradient>
        <radialGradient id="halo">
          <stop stopColor="#baff8c" stopOpacity=".6" />
          <stop offset="1" stopColor="#9fff88" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#dots)" d="M0 0H520V300H0Z" />
      <g transform="translate(302 154)">
        {[48, 90, 132, 175, 218, 261].map((r) => (
          <circle
            key={r}
            r={r}
            fill="none"
            stroke="#76dfb2"
            strokeOpacity=".32"
            strokeDasharray={r === 175 ? "3 5" : ""}
          />
        ))}
        {Array.from({ length: 12 }, (_, i) => (
          <path
            key={i}
            d="M0 0H270"
            transform={"rotate(" + 30 * i + ")"}
            stroke="#7cd3ac"
            opacity=".19"
          />
        ))}
        <path d="M0 0L-32 -226A228 228 0 0 1 199 -111Z" fill="url(#beam)" />
        <path d="M0 0L199 -111" stroke="#bbff9b" strokeWidth="1.5" />
        {[
          [0, 0],
          [-86, -27],
          [68, -93],
          [119, 57],
          [-105, 81],
          [184, -34],
        ].map(([x, y], i) => (
          <g key={i} transform={"translate(" + x + " " + y + ")"}>
            <circle r={i ? 20 : 34} fill="url(#halo)" />
            <circle r={i ? 9 : 15} fill="none" stroke="#b5ff95" opacity=".55" />
            <circle r={i ? 4 : 7} fill="#c7ff98" />
          </g>
        ))}
      </g>
    </svg>
  );
}
