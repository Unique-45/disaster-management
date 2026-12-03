import sharp from 'sharp';
import { ValidationError } from '../utils/errors.js';

export const maximumProfilePhotoBase64Length = 800_000;

export async function normalizeCitizenProfilePhoto(base64: string) {
  try {
    const bytes = Buffer.from(base64, 'base64');
    if (!bytes.length || bytes.length > 600_000 || bytes.toString('base64') !== base64) {
      throw new Error('Invalid photograph encoding');
    }
    const image = sharp(bytes, { failOn: 'warning', limitInputPixels: 12_000_000 });
    const { format, pages } = await image.metadata();
    if ((format !== 'jpeg' && format !== 'png') || (pages ?? 1) !== 1) {
      throw new Error('Invalid photograph format');
    }
    return await image.autoOrient().resize(384, 384, {
      fit: 'inside',
      withoutEnlargement: true
    }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    throw new ValidationError('Choose a valid JPEG or PNG of at most 600,000 bytes and 12,000,000 pixels.');
  }
}
