import type { CSSProperties } from "react";

type EdgeBrandProps = {
  compact?: boolean;
  className?: string;
};

export default function EdgeBrand({ compact = false, className = "" }: EdgeBrandProps) {
  return (
    <a className={`brand ${compact ? "brand-compact" : ""} ${className}`.trim()} href="#home" aria-label="YEMZY EDGE home">
      <svg className="edge-mark" viewBox="0 0 52 52" role="img" aria-label="YEMZY EDGE symbol" style={{ "--logo-delay": "0ms" } as CSSProperties}>
        <path className="mark-track" d="M8 39V13L26 4L44 13V39L26 48L8 39Z" />
        <path className="mark-route" d="M15 34V18L26 12L37 18V31L26 37H18" />
        <path className="mark-spark" d="M19 26H33" />
      </svg>
      <span className="brand-word" aria-label="YEMZY EDGE">
        <span className="brand-yemzy">YEMZY</span>
        <span className="brand-edge">EDGE</span>
      </span>
    </a>
  );
}
