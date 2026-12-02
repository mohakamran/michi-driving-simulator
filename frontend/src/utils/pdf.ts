/**
 * A minimal PDF writer: one full-bleed JPEG image per page. JPEG data is
 * embedded as-is (DCTDecode), so the report can be drawn on a canvas — with
 * Japanese text in the system font — and saved as a real PDF without any
 * library. Pages are A4 portrait by default.
 */
export interface PdfPage {
  /** Baseline JPEG bytes. */
  jpeg: Uint8Array;
  /** Pixel size of the image. */
  width: number;
  height: number;
}

export const A4_PT = { w: 595.28, h: 841.89 };

const enc = new TextEncoder();

/** PDF literal string, ASCII only (other characters become '?'). */
function pdfString(s: string): string {
  return `(${s.replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1')})`;
}

export function jpegPagesToPdf(pages: PdfPage[], info: { title?: string } = {}, size = A4_PT): Uint8Array {
  if (!pages.length) throw new Error('PDF needs at least one page');
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array | string) => {
    const bytes = typeof b === 'string' ? enc.encode(b) : b;
    chunks.push(bytes);
    length += bytes.length;
  };
  // Object numbers: 1 catalog, 2 pages, 3 info, then per page: page, content, image.
  const pageObj = (i: number) => 4 + i * 3;
  const obj = (n: number, body: () => void) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
    body();
    push('\nendobj\n');
  };

  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageObj(i)} 0 R`).join(' ')}] >>`));
  obj(3, () => push(`<< /Title ${pdfString(info.title ?? 'Report')} /Producer (MICHI) >>`));
  pages.forEach((p, i) => {
    const n = pageObj(i);
    const content = `q ${size.w.toFixed(2)} 0 0 ${size.h.toFixed(2)} 0 0 cm /Im0 Do Q`;
    obj(n, () =>
      push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size.w.toFixed(2)} ${size.h.toFixed(2)}] /Resources << /XObject << /Im0 ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`),
    );
    obj(n + 1, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(n + 2, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`);
      push(p.jpeg);
      push('\nendstream');
    });
  });
  const count = 4 + pages.length * 3;
  const xref = length;
  let table = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let n = 1; n < count; n++) table += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  push(table);
  push(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

/** Decode a `data:image/jpeg;base64,...` URL into bytes. */
export function dataUrlToBytes(url: string): Uint8Array {
  const b64 = url.slice(url.indexOf(',') + 1);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
