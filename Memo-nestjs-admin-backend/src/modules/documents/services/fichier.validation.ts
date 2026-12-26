import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { createHash } from 'crypto';

/** Fichier reçu par l'intercepteur d'envoi (stockage en mémoire). */
export interface FichierTeleverse {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

/** Taille maximale d'un fichier ; alignée sur la limite du bucket Storage (migration 0007). */
export const TAILLE_MAX_FICHIER_OCTETS = 50 * 1024 * 1024;

export interface FichierVerifie {
  typeMime: string;
  extension: string;
  empreinteSha256: string;
  taille: number;
  nomFichier: string;
}

const MARQUES_HEIF = ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'];

/**
 * Détermine le vrai type d'un fichier à partir de ses premiers octets (« nombre magique »),
 * sans faire confiance au nom ni au type annoncé par le client.
 * Formats acceptés (cahier des charges 4.1) : PDF, JPEG, PNG, HEIC/HEIF.
 */
export function detecterType(buffer: Buffer): { typeMime: string; extension: string } | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    return { typeMime: 'application/pdf', extension: 'pdf' };
  }
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { typeMime: 'image/png', extension: 'png' };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { typeMime: 'image/jpeg', extension: 'jpg' };
  }
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('latin1') === 'ftyp') {
    const marque = buffer.subarray(8, 12).toString('latin1');
    if (MARQUES_HEIF.includes(marque)) {
      return { typeMime: 'image/heic', extension: 'heic' };
    }
  }
  return null;
}

/** Vérifie un fichier reçu et calcule son empreinte SHA-256. */
export function verifierFichier(fichier: FichierTeleverse | undefined): FichierVerifie {
  if (!fichier || !fichier.buffer || fichier.size === 0) {
    throw new BadRequestException('Aucun fichier reçu (champ « fichier »).');
  }
  if (fichier.size > TAILLE_MAX_FICHIER_OCTETS) {
    throw new PayloadTooLargeException(
      `Fichier trop volumineux : ${Math.ceil(TAILLE_MAX_FICHIER_OCTETS / 1024 / 1024)} Mo au maximum.`,
    );
  }
  const type = detecterType(fichier.buffer);
  if (!type) {
    throw new BadRequestException('Format non pris en charge : PDF, JPEG, PNG ou HEIC uniquement.');
  }
  return {
    typeMime: type.typeMime,
    extension: type.extension,
    empreinteSha256: createHash('sha256').update(fichier.buffer).digest('hex'),
    taille: fichier.size,
    nomFichier: nettoyerNomFichier(fichier.originalname, type.extension),
  };
}

/** Nom de fichier affichable : sans chemin ni caractères de contrôle, longueur bornée. */
export function nettoyerNomFichier(nom: string | undefined, extension: string): string {
  // Le nom arrive parfois décodé en latin1 alors qu'il était en UTF-8 (« Ã© » au lieu de « é ») :
  // on le réinterprète, sauf si la conversion abîme un nom déjà correct.
  const original = nom ?? '';
  const reinterprete = Buffer.from(original, 'latin1').toString('utf8');
  // eslint-disable-next-line no-control-regex
  const dejaUnicode = /[^\u0000-ÿ]/.test(original);
  const brut = dejaUnicode || reinterprete.includes('�') ? original : reinterprete;
  const sansChemin = brut.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const propre = sansChemin.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  const resultat = propre.length > 0 ? propre : `document.${extension}`;
  return resultat.length > 200 ? resultat.slice(resultat.length - 200) : resultat;
}

/** Titre par défaut : le nom du fichier sans son extension. */
export function titreDepuisNom(nomFichier: string): string {
  const sansExtension = nomFichier.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return (sansExtension || nomFichier).slice(0, 255);
}
