import { qrShape } from "@/lib/qr";
import type { WithClassName } from "@/types";

/**
 * A scannable QR code, drawn on the server (no QR code reaches the browser's JavaScript). Dark squares on a light
 * tile with a 4-module quiet zone, because phone cameras read that far more reliably than light-on-dark.
 */
export function QrCode({ value, label, className = "" }: { value: string; label: string } & WithClassName) {
  const { size, path } = qrShape(value);
  const quiet = 4;
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`${-quiet} ${-quiet} ${size + quiet * 2} ${size + quiet * 2}`}
      shapeRendering="crispEdges"
      className={`rounded-2xl bg-white text-ink ${className}`}
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}
