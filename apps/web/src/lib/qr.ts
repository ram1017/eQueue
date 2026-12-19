import QRCode from "qrcode";

export type QrShape = {
  /** Modules (squares) per side, without the quiet zone. */
  size: number;
  /** One SVG path covering every dark module, one unit per module. */
  path: string;
};

/**
 * The QR code for `text` as a single SVG path. Error correction "M" survives a scuffed print or a cracked phone
 * screen (about 15% of the code). Pure: the same text always gives the same shape.
 */
export function qrShape(text: string): QrShape {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const parts: string[] = [];
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) parts.push(`M${col} ${row}h1v1h-1z`);
    }
  }
  return { size: modules.size, path: parts.join("") };
}
