import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PDFParse } from 'pdf-parse';
import { OcrService } from './ocr.service';
import { ECHELLE_RENDU_OCR, SEUIL_TEXTE_PAGE } from '../rag.constants';
import { ErreurDefinitive } from './erreurs';

/** Texte extrait d'une page (ou d'une image), avec la zone du bloc quand elle est connue. */
export interface BlocExtrait {
  page: number;
  texte: string;
  zone: { x: number; y: number; largeur: number; hauteur: number } | null;
}

export interface ResultatExtraction {
  blocs: BlocExtrait[];
  nbPages: number;
  pagesOcr: number;
}

/**
 * Étape « extraction » du pipeline (README RAG, 4.2 étape 3) :
 * - PDF : texte natif page par page ; une page sans texte (scannée) est rendue en image puis OCR ;
 * - images JPEG et PNG : OCR ; HEIC (photos d'iPhone) : converti en JPEG puis OCR.
 * La page est toujours conservée : c'est elle qui permettra d'ouvrir la preuve au bon endroit.
 */
@Injectable()
export class ExtractionService {
  private readonly logger = new Logger(ExtractionService.name);
  private readonly pagesMax: number;

  constructor(
    private readonly ocr: OcrService,
    config: ConfigService,
  ) {
    this.pagesMax = Number(config.get('RAG_PAGES_MAX')) || 300;
  }

  async extraire(contenu: Buffer, typeMime: string): Promise<ResultatExtraction> {
    switch (typeMime) {
      case 'application/pdf':
        return this.extrairePdf(contenu);
      case 'image/png':
      case 'image/jpeg':
        return this.extraireImage(contenu);
      case 'image/heic':
      case 'image/heif':
        return this.extraireImage(await this.convertirHeic(contenu));
      default:
        throw new ErreurDefinitive(`Format non pris en charge pour l’indexation : ${typeMime}.`);
    }
  }

  private async extrairePdf(contenu: Buffer): Promise<ResultatExtraction> {
    const parseur = new PDFParse({ data: contenu });
    try {
      let texte;
      try {
        texte = await parseur.getText({ first: this.pagesMax });
      } catch (err: any) {
        // PDF protégé par mot de passe, corrompu ou illisible : inutile de réessayer
        throw new ErreurDefinitive(`PDF illisible : ${err?.message ?? 'erreur inconnue'}`);
      }
      if (texte.total > this.pagesMax) {
        this.logger.warn(`PDF de ${texte.total} pages : seules les ${this.pagesMax} premières sont indexées`);
      }

      const blocs: BlocExtrait[] = [];
      const pagesScannees: number[] = [];
      for (const page of texte.pages) {
        const propre = nettoyerTexte(page.text);
        if (propre.replace(/\s/g, '').length < SEUIL_TEXTE_PAGE) {
          pagesScannees.push(page.num);
        } else {
          blocs.push(...decouperParagraphes(propre).map((t) => ({ page: page.num, texte: t, zone: null })));
        }
      }

      // Pages scannées : rendu en image, une page à la fois pour limiter la mémoire
      for (const numero of pagesScannees) {
        const capture = await parseur.getScreenshot({
          partial: [numero],
          scale: ECHELLE_RENDU_OCR,
          imageBuffer: true,
          imageDataUrl: false,
        });
        const rendu = capture.pages[0];
        if (!rendu?.data) continue;
        const reconnus = await this.ocr.reconnaitre(Buffer.from(rendu.data), {
          largeur: rendu.width,
          hauteur: rendu.height,
        });
        blocs.push(...reconnus.map((b) => ({ page: numero, texte: b.texte, zone: b.zone })));
      }

      blocs.sort((a, b) => a.page - b.page);
      return { blocs, nbPages: Math.min(texte.total, this.pagesMax), pagesOcr: pagesScannees.length };
    } finally {
      await parseur.destroy().catch(() => undefined);
    }
  }

  private async extraireImage(image: Buffer): Promise<ResultatExtraction> {
    const reconnus = await this.ocr.reconnaitre(image);
    return {
      blocs: reconnus.map((b) => ({ page: 1, texte: b.texte, zone: b.zone })),
      nbPages: 1,
      pagesOcr: 1,
    };
  }

  private async convertirHeic(contenu: Buffer): Promise<Buffer> {
    try {
      // Bibliothèque sans déclaration de types : chargée dynamiquement
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const convertir = require('heic-convert') as (options: {
        buffer: Buffer;
        format: 'JPEG' | 'PNG';
        quality?: number;
      }) => Promise<ArrayBuffer>;
      const jpeg = await convertir({ buffer: contenu, format: 'JPEG', quality: 0.92 });
      return Buffer.from(jpeg);
    } catch (err: any) {
      throw new ErreurDefinitive(`Image HEIC illisible : ${err?.message ?? 'erreur inconnue'}`);
    }
  }
}

/** Retire les caractères de contrôle et les espaces superflus, en gardant les sauts de paragraphe. */
export function nettoyerTexte(texte: string): string {
  return (
    texte
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
      .replace(/-\n(?=[a-zà-ÿ])/g, '') // mot coupé en fin de ligne
      .replace(/[ \t]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
  );
}

/** Découpe le texte d'une page en paragraphes (séparés par une ligne vide). */
export function decouperParagraphes(texte: string): string[] {
  return texte
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s*\n\s*/g, ' ').trim())
    .filter((p) => p.length > 0);
}
