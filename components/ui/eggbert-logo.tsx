interface EggbertLogoProps {
  size?: number;
  bg?: string;
}

export function EggbertLogo({ size = 32, bg = "#57068C" }: EggbertLogoProps) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: "50% 50% 45% 45%",
        background: bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <svg
        width={size * 0.6}
        height={size * 0.6}
        viewBox="0 0 22 22"
        fill="none"
      >
        <circle cx="8" cy="12" r="2" fill="white" opacity="0.9" />
        <circle cx="14" cy="12" r="2" fill="white" opacity="0.9" />
        <path
          d="M8 16.5c.8.8 2 1.3 3 1.3s2.2-.5 3-1.3"
          stroke="white"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M11 4C7 4 4 7.5 4 11.5S7 19 11 19s7-3.5 7-7.5S15 4 11 4z"
          stroke="white"
          strokeWidth="1.4"
          fill="none"
        />
      </svg>
    </div>
  );
}
