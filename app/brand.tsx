export function Brand() {
  return (
    <div className="flex items-center gap-2.5 text-[22px] font-semibold tracking-tight">
      <svg width="33" height="33" viewBox="0 0 36 36" fill="currentColor">
        <path d="M2 16a14 14 0 1 1 8 12.65L2 31l2.2-7.4A14 14 0 0 1 2 16Z" />
        <path d="M16 31a16 16 0 0 0 15-18 12 12 0 0 1 1.2 14.5L34 34l-6.7-2a12 12 0 0 1-11.3-1Z" />
      </svg>
      Quick Chat
    </div>
  );
}
export function Artwork() {
  return (
    <svg aria-hidden className="w-full overflow-visible" viewBox="0 0 600 600">
      <defs>
        <linearGradient id="silver" x2=".55" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".48" stopColor="#eee" />
          <stop offset="1" stopColor="#aaa" />
        </linearGradient>
        <linearGradient id="coal" x2=".35" y2="1">
          <stop stopColor="#68686a" />
          <stop offset=".5" stopColor="#3a3a3c" />
          <stop offset="1" stopColor="#1b1b1c" />
        </linearGradient>
        <linearGradient id="edge" x2="0" y2="1">
          <stop stopColor="#fafafa" />
          <stop offset="1" stopColor="#565656" />
        </linearGradient>
        <filter id="shadow" x="-50%" y="-50%" width="200%" height="220%">
          <feDropShadow
            dx="4"
            dy="18"
            stdDeviation="18"
            floodColor="black"
            floodOpacity=".58"
          />
        </filter>
        <path
          id="bubble"
          d="M-125 0C-125-62-69-106 0-106S125-62 125 0 69 106 0 106Q-24 106-46 99Q-71 115-107 114Q-116 113-110 106Q-94 90-92 72Q-125 42-125 0Z"
        />
        <path
          id="star"
          d="M0-18Q1-1 15 0Q1 1 0 18Q-1 1-15 0Q-1-1 0-18"
          fill="white"
        />
      </defs>
      {[180, 240, 300, 360, 420, 480].map((r, i) => (
        <circle
          key={r}
          cx="300"
          cy="300"
          r={r}
          stroke="white"
          strokeOpacity={0.115 - i * 0.018}
          fill="none"
        />
      ))}
      <g transform="translate(253 248) rotate(-12)" filter="url(#shadow)">
        <use href="#bubble" fill="#868686" y="6" />
        <use
          href="#bubble"
          fill="url(#silver)"
          stroke="url(#edge)"
          strokeWidth="2"
        />
        {[-43, 0, 43].map((x) => (
          <circle key={x} cx={x} r="13" fill="url(#coal)" />
        ))}
      </g>
      <g
        transform="translate(377 355) rotate(12) scale(-.88 .88)"
        filter="url(#shadow)"
      >
        <use href="#bubble" y="6" fill="#121212" />
        <use
          href="#bubble"
          fill="url(#coal)"
          stroke="url(#edge)"
          strokeWidth="2"
          strokeOpacity=".65"
        />
        {[-43, 0, 43].map((x) => (
          <circle key={x} cx={x} r="13" fill="url(#silver)" />
        ))}
      </g>
      <use href="#star" transform="translate(425 158) scale(.95)" />
      <use href="#star" transform="translate(446 135) scale(.43)" />
      <use href="#star" transform="translate(155 417) scale(.65)" />
    </svg>
  );
}
