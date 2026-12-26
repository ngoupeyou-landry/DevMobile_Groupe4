import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { tmpdir } from 'os';
import { join } from 'path';
import { createWorker, Worker } from 'tesseract.js';

/** Bloc de texte reconnu, avec sa position (relative à l'image, entre 0 et 1). */
export interface BlocReconnu {
  texte: string;
  zone: { x: number; y: number; largeur: number; hauteur: number } | null;
}

/**
 * OCR des pages scannées et des photos (Tesseract.js, sans service externe).
 *
 * Un seul moteur est créé au premier besoin puis réutilisé ; les données de langue sont
 * téléchargées une seule fois dans TESSERACT_CACHE_PATH. Le moteur est arrêté avec le Worker.
 */
@Injectable()
export class OcrService implements OnModuleDestroy {
  private readonly logger = new Logger(OcrService.name);
  private moteur: Promise<Worker> | null = null;
  private readonly langues: string;
  private readonly dossierCache: string;

  constructor(config: ConfigService) {
    this.langues = config.get<string>('OCR_LANGUES') || 'fra+eng';
    this.dossierCache = config.get<string>('TESSERACT_CACHE_PATH') || join(tmpdir(), 'memo-tessdata');
  }

  /**
   * Reconnaît le texte d'une image (PNG ou JPEG), paragraphe par paragraphe.
   * `dimensions` : taille de l'image en pixels, pour exprimer les zones en proportion de la page.
   */
  async reconnaitre(image: Buffer, dimensions?: { largeur: number; hauteur: number } | null): Promise<BlocReconnu[]> {
    const moteur = await this.obtenirMoteur();
    const { data } = await moteur.recognize(image, {}, { text: true, blocks: true });

    const taille = dimensions ?? dimensionsImage(image);
    const largeur = Math.max(1, taille?.largeur ?? Math.max(1, ...(data.blocks ?? []).map((b) => b.bbox.x1)));
    const hauteur = Math.max(1, taille?.hauteur ?? Math.max(1, ...(data.blocks ?? []).map((b) => b.bbox.y1)));
    const blocs: BlocReconnu[] = [];
    for (const bloc of data.blocks ?? []) {
      for (const paragraphe of bloc.paragraphs ?? []) {
        const texte = paragraphe.text.replace(/\s+/g, ' ').trim();
        if (texte.length === 0 || paragraphe.confidence < 30) continue;
        const { x0, y0, x1, y1 } = paragraphe.bbox;
        blocs.push({
          texte,
          zone: {
            x: arrondir(x0 / largeur),
            y: arrondir(y0 / hauteur),
            largeur: arrondir((x1 - x0) / largeur),
            hauteur: arrondir((y1 - y0) / hauteur),
          },
        });
      }
    }
    // Repli : pas de structure en blocs, mais du texte
    if (blocs.length === 0 && data.text.trim().length > 0) {
      blocs.push({ texte: data.text.replace(/\s+/g, ' ').trim(), zone: null });
    }
    return blocs;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.moteur) {
      const moteur = await this.moteur.catch(() => null);
      await moteur?.terminate();
      this.moteur = null;
    }
  }

  private obtenirMoteur(): Promise<Worker> {
    if (!this.moteur) {
      this.logger.log(`Démarrage du moteur OCR (langues : ${this.langues})`);
      this.moteur = createWorker(this.langues, 1, { cachePath: this.dossierCache }).catch((err) => {
        this.moteur = null;
        throw err;
      });
    }
    return this.moteur;
  }
}

/** Largeur et hauteur d'une image PNG ou JPEG, lues dans son en-tête (null si inconnues). */
export function dimensionsImage(image: Buffer): { largeur: number; hauteur: number } | null {
  // PNG : bloc IHDR, juste après la signature
  if (image.length >= 24 && image.readUInt32BE(0) === 0x89504e47) {
    return { largeur: image.readUInt32BE(16), hauteur: image.readUInt32BE(20) };
  }
  // JPEG : premier marqueur SOFn (0xC0 à 0xCF, sauf 0xC4, 0xC8 et 0xCC)
  if (image.length >= 4 && image[0] === 0xff && image[1] === 0xd8) {
    let i = 2;
    while (i + 9 < image.length) {
      if (image[i] !== 0xff) {
        i++;
        continue;
      }
      const marqueur = image[i + 1];
      const longueur = image.readUInt16BE(i + 2);
      if (marqueur >= 0xc0 && marqueur <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marqueur)) {
        return { hauteur: image.readUInt16BE(i + 5), largeur: image.readUInt16BE(i + 7) };
      }
      i += 2 + longueur;
    }
  }
  return null;
}

function arrondir(valeur: number): number {
  return Math.round(Math.min(1, Math.max(0, valeur)) * 10_000) / 10_000;
}
