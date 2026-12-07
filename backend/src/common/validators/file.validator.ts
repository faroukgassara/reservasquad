import { BadRequestException, HttpStatus } from '@nestjs/common';
import { Request } from 'express';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
export const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

// No SVG: it can carry scripts that run when the file is opened.
export const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif)$/i;

export const ALLOWED_DOC_MIME_TYPES = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  'application/pdf',
];

export const ALLOWED_DOC_EXTENSIONS = /\.(jpe?g|png|webp|gif|pdf)$/i;

export function assertValidImageFile(file?: Express.Multer.File): void {
  if (!file) {
    throw new BadRequestException('Aucun fichier fourni.');
  }

  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.test(file.originalname || '');
  const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype?.toLowerCase());

  if (!hasValidExt || !hasValidMime) {
    throw new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Type d\'image non valide. Seuls les formats PNG, JPG, JPEG, WebP et GIF sont acceptés.',
    });
  }

  if (file.size && file.size > MAX_IMAGE_SIZE) {
    throw new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      message: `La taille du fichier dépasse la limite autorisée (${MAX_IMAGE_SIZE / (1024 * 1024)} Mo).`,
    });
  }
}

export function assertValidDocOrImageFile(file?: Express.Multer.File): void {
  if (!file) {
    throw new BadRequestException('Aucun fichier fourni.');
  }

  const hasValidExt = ALLOWED_DOC_EXTENSIONS.test(file.originalname || '');
  const hasValidMime = ALLOWED_DOC_MIME_TYPES.includes(file.mimetype?.toLowerCase());

  if (!hasValidExt || !hasValidMime) {
    throw new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Type de fichier non valide. Seuls les formats PNG, JPG, JPEG, WebP, GIF et PDF sont acceptés.',
    });
  }

  if (file.size && file.size > MAX_DOCUMENT_SIZE) {
    throw new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      message: `La taille du fichier dépasse la limite autorisée (${MAX_DOCUMENT_SIZE / (1024 * 1024)} Mo).`,
    });
  }
}

const onValidateImgOrPdf = (
  req: Request,
  file: Express.Multer.File,
  callback: (error: Error | null, acceptFile: boolean) => void,
) => {
  if (!file) {
    return callback(
      new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Aucun fichier fourni.',
      }),
      false,
    );
  }

  const hasValidExt = ALLOWED_DOC_EXTENSIONS.test(file.originalname || '');
  const hasValidMime = ALLOWED_DOC_MIME_TYPES.includes(file.mimetype?.toLowerCase());

  if (!hasValidExt || !hasValidMime) {
    return callback(
      new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Type de fichier non valide. Seuls les formats PNG, JPG, JPEG, WebP, GIF ou PDF sont acceptés.',
      }),
      false,
    );
  }

  if (file.size && file.size > MAX_DOCUMENT_SIZE) {
    return callback(
      new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `La taille du fichier dépasse la limite autorisée (${MAX_DOCUMENT_SIZE / (1024 * 1024)} Mo).`,
      }),
      false,
    );
  }

  callback(null, true);
};

const validateImgOrPdf: MulterOptions = {
  limits: {
    fileSize: MAX_DOCUMENT_SIZE,
    files: 1,
  },
  fileFilter: onValidateImgOrPdf,
};

const onValidateImgOnly = (
  req: Request,
  file: Express.Multer.File,
  callback: (error: Error | null, acceptFile: boolean) => void,
) => {
  if (!file) {
    return callback(
      new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Aucun fichier fourni.',
      }),
      false,
    );
  }

  const hasValidExt = ALLOWED_IMAGE_EXTENSIONS.test(file.originalname || '');
  const hasValidMime = ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype?.toLowerCase());

  if (!hasValidExt || !hasValidMime) {
    return callback(
      new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: 'Type d\'image non valide. Seuls les formats PNG, JPG, JPEG, WebP et GIF sont acceptés.',
      }),
      false,
    );
  }

  if (file.size && file.size > MAX_IMAGE_SIZE) {
    return callback(
      new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        message: `La taille du fichier dépasse la limite autorisée (${MAX_IMAGE_SIZE / (1024 * 1024)} Mo).`,
      }),
      false,
    );
  }

  callback(null, true);
};

const validateImgOnly: MulterOptions = {
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1,
  },
  fileFilter: onValidateImgOnly,
};

/** Newsletter editor: images, plus the document types its "attach a file" button offers. */
export const NEWSLETTER_MEDIA_EXTENSIONS = /\.(jpe?g|png|webp|gif|pdf|docx?|xlsx?|pptx?|txt|zip)$/i;
export const MAX_NEWSLETTER_MEDIA_SIZE = 25 * 1024 * 1024; // 25 MB

export const validateNewsletterMedia: MulterOptions = {
  limits: { fileSize: MAX_NEWSLETTER_MEDIA_SIZE, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!NEWSLETTER_MEDIA_EXTENSIONS.test(file.originalname || '')) {
      return callback(
        new BadRequestException('Type de fichier non autorisé (images, PDF, documents Office, TXT ou ZIP).'),
        false,
      );
    }
    callback(null, true);
  },
};

const startsWith = (...signature: number[]) => (data: Buffer) =>
  signature.every((byte, index) => data[index] === byte);
const textAt = (offset: number, text: string) => (data: Buffer) =>
  data.subarray(offset, offset + text.length).toString('latin1') === text;

const isZip = startsWith(0x50, 0x4b); // docx, xlsx and pptx are zip files
const isOle = startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1); // old doc, xls, ppt
const isJpeg = startsWith(0xff, 0xd8, 0xff);

/** For each extension we store: does the file really start like that kind of file? */
const CONTENT_CHECKS: Record<string, (data: Buffer) => boolean> = {
  jpg: isJpeg,
  jpeg: isJpeg,
  png: startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  gif: (data) => textAt(0, 'GIF87a')(data) || textAt(0, 'GIF89a')(data),
  webp: (data) => textAt(0, 'RIFF')(data) && textAt(8, 'WEBP')(data),
  pdf: textAt(0, '%PDF-'),
  zip: isZip,
  docx: isZip,
  xlsx: isZip,
  pptx: isZip,
  doc: isOle,
  xls: isOle,
  ppt: isOle,
  // Plain text has no signature; a NUL byte means it is a binary file under another name.
  txt: (data) => !data.includes(0),
};

/**
 * Last check before a file is written: the name and declared type come from the sender and can be
 * anything, so the first bytes must match the extension.
 */
export function assertSafeUpload(file: Express.Multer.File): void {
  const extension = /\.([a-z0-9]+)$/i.exec(file.originalname || '')?.[1]?.toLowerCase() ?? '';
  const check = CONTENT_CHECKS[extension];
  if (!check || !file.buffer?.length || !check(file.buffer)) {
    throw new BadRequestException('Le contenu du fichier ne correspond pas à un type autorisé.');
  }
}

const formatClientRegisterFileKey = (environment: string, fileName: string, userId: string): string => {
  return `${environment}/clientRegisterFiles/${userId}/${fileName}`;
};

const formatUserProfilePhotoKey = (environment: string, fileName: string, userId: string): string => {
  return `${environment}/userProfilePhoto/${userId}/${fileName}`;
};

const formatProductImageKey = (environment: string, fileName: string, productId: string): string => {
  return `${environment}/products/images/${productId}/${fileName}`;
};

const formatProductDocumentKey = (environment: string, fileName: string, productId: string): string => {
  return `${environment}/products/documents/${productId}/${fileName}`;
};

const formatPromoImageKey = (environment: string, fileName: string, productId: string): string => {
  return `${environment}/promos/images/${productId}/${fileName}`;
};

const formatPromoDocumentKey = (environment: string, fileName: string, productId: string): string => {
  return `${environment}/promos/documents/${productId}/${fileName}`;
};

const formatLogFileKey = (environment: string, date: string): string => {
  return `${environment}/logs/${date}.log`;
};

export {
  validateImgOrPdf,
  formatClientRegisterFileKey,
  validateImgOnly,
  formatUserProfilePhotoKey,
  formatProductImageKey,
  formatProductDocumentKey,
  formatPromoImageKey,
  formatPromoDocumentKey,
  formatLogFileKey,
};