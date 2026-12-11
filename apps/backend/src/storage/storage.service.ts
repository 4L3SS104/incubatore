import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { dirname, join, normalize, resolve, sep } from 'node:path';
import { loadConfig } from '../config/env.js';
import { AllowedType } from './file-type.js';

/**
 * Salva immagini e file nel volume Docker (UPLOAD_DIR).
 * Nel database va solo il percorso relativo restituito da `save`.
 * Il nome su disco è sempre un UUID: il nome originale resta nel DB.
 */
@Injectable()
export class StorageService {
  private readonly root = resolve(loadConfig().uploadDir);

  async save(folder: string, data: Buffer, type: AllowedType): Promise<string> {
    const relative = join(folder, `${randomUUID()}.${type}`);
    const absolute = this.absolute(relative);
    await mkdir(dirname(absolute), { recursive: true });
    await writeFile(absolute, data);
    return relative.split(sep).join('/');
  }

  read(relative: string): Promise<Buffer> {
    return readFile(this.absolute(relative));
  }

  async remove(relative: string): Promise<void> {
    await unlink(this.absolute(relative)).catch(() => undefined);
  }

  /** Impedisce di uscire dalla cartella degli upload (es. `../../etc/passwd`). */
  absolute(relative: string): string {
    const full = resolve(this.root, normalize(relative));
    if (full !== this.root && !full.startsWith(this.root + sep)) {
      throw new Error('Percorso non valido');
    }
    return full;
  }
}
