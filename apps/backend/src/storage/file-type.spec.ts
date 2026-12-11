import { describe, expect, it } from 'vitest';
import { detectFileType } from './file-type.js';

describe('detectFileType', () => {
  it('riconosce un PNG dal magic number, non dal nome', () => {
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
    expect(detectFileType(png, 'foto.jpg')).toBe('png');
  });

  it('riconosce un PDF', () => {
    expect(detectFileType(Buffer.from('%PDF-1.7\n...'), 'x.pdf')).toBe('pdf');
  });

  it('distingue un DOCX da uno ZIP qualsiasi', () => {
    const zip = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0]);
    expect(detectFileType(zip, 'relazione.docx')).toBe('docx');
    expect(detectFileType(zip, 'archivio.zip')).toBe('zip');
  });

  it('accetta testo semplice solo con estensione .txt', () => {
    expect(detectFileType(Buffer.from('ciao'), 'note.txt')).toBe('txt');
    expect(detectFileType(Buffer.from('<script>'), 'pagina.html')).toBeNull();
  });

  it('rifiuta un eseguibile', () => {
    expect(detectFileType(Buffer.from([0x4d, 0x5a, 0x90, 0x00]), 'programma.exe')).toBeNull();
  });
});
