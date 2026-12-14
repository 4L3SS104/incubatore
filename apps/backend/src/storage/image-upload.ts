import { HttpStatus } from '@nestjs/common';
import { apiError } from '../common/api-error.js';
import { type AllowedType, detectFileType, IMAGE_TYPES } from './file-type.js';

/** Immagini (copertine, avatar, prove): JPG, PNG o WebP fino a 5 MB (ADR-006). */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** File caricato con multipart (quello che serve di `Express.Multer.File`). */
export interface UploadedImage {
  buffer: Buffer;
  originalname: string;
  size: number;
}

/** Controlla presenza, peso e tipo reale (dal contenuto, non dal nome). Restituisce il tipo per `StorageService.save`. */
export function checkImage(file: UploadedImage | undefined): AllowedType {
  if (!file) throw apiError(HttpStatus.BAD_REQUEST, 'IMAGE_REQUIRED', 'Manca il file immagine');
  if (file.size > IMAGE_MAX_BYTES) {
    throw apiError(HttpStatus.PAYLOAD_TOO_LARGE, 'FILE_TOO_LARGE', "L'immagine supera i 5 MB");
  }
  const type = detectFileType(file.buffer, file.originalname);
  if (!type || !IMAGE_TYPES.includes(type)) {
    throw apiError(HttpStatus.BAD_REQUEST, 'FILE_TYPE_NOT_ALLOWED', "L'immagine deve essere JPG, PNG o WebP");
  }
  return type;
}
