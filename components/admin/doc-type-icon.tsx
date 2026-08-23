import { colorsForType, type TypeColor } from "@/lib/doc-type-colors";

interface DocTypeIconProps {
  type: string | undefined;
  customColors?: Record<string, TypeColor>;
  size?: number;
  onClick?: () => void;
}

export function DocTypeIcon({
  type,
  customColors,
  size = 36,
  onClick,
}: DocTypeIconProps) {
  const color = colorsForType(type, customColors);
  const letter = (type ?? "?")[0].toUpperCase();

  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        background: color.light,
        border: `1px solid ${color.accent}33`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
        cursor: onClick ? "pointer" : "default",
        position: "relative",
      }}
    >
      <svg
        width={size * 0.55}
        height={size * 0.55}
        viewBox="0 0 20 20"
        fill="none"
      >
        <path
          d="M5 3h7l4 4v11a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z"
          fill={color.accent}
          opacity="0.15"
          stroke={color.accent}
          strokeWidth="1.2"
        />
        <path d="M12 3v4h4" stroke={color.accent} strokeWidth="1.2" />
        <text
          x="50%"
          y="68%"
          dominantBaseline="middle"
          textAnchor="middle"
          fill={color.accent}
          fontSize="7"
          fontWeight="700"
        >
          {letter}
        </text>
      </svg>
    </div>
  );
}
