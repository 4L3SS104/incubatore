/**
 * Riconosce il tipo reale di un file dai primi byte (magic number),
 * senza fidarsi del nome o del Content-Type mandato dal browser.
 */
export type AllowedType = 'jpg' | 'png' | 'webp' | 'pdf' | 'zip' | 'docx' | 'xlsx' | 'pptx' | 'txt';

export const IMAGE_TYPES: readonly AllowedType[] = ['jpg', 'png', 'webp'];

export const MIME_TYPES: Record<AllowedType, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  zip: 'application/zip',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
};

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  buf.length >= offset + bytes.length && bytes.every((b, i) => buf[offset + i] === b);

export function detectFileType(buf: Buffer, originalName = ''): AllowedType | null {
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return 'jpg';
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (startsWith(buf, [0x52, 0x49, 0x46, 0x46]) && startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)) return 'webp';
  if (startsWith(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf';
  if (startsWith(buf, [0x50, 0x4b, 0x03, 0x04])) {
    // DOCX/XLSX/PPTX sono ZIP: li distinguiamo dall'estensione, il contenuto resta uno ZIP valido.
    const ext = originalName.toLowerCase().split('.').pop();
    if (ext === 'docx' || ext === 'xlsx' || ext === 'pptx') return ext;
    return 'zip';
  }
  // Testo semplice: niente byte NUL e UTF-8 valido nei primi 4 KB.
  const head = buf.subarray(0, 4096);
  if (head.length > 0 && !head.includes(0) && Buffer.from(head.toString('utf8'), 'utf8').equals(head)) {
    return originalName.toLowerCase().endsWith('.txt') ? 'txt' : null;
  }
  return null;
}
