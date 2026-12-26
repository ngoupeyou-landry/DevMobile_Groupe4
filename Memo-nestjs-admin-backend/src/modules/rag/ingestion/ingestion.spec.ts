import { ConfigService } from '@nestjs/config';
import { couperLongTexte, detecterLangue, segmenter } from './segmentation';
import { ExtractionService, decouperParagraphes, nettoyerTexte } from './extraction.service';
import { OcrService, dimensionsImage } from './ocr.service';
import { ErreurDefinitive } from './erreurs';
import { FacticeEmbeddingProvider } from '../embeddings/factice-embedding.provider';
import { normaliser } from '../embeddings/embedding.provider';
import { DIMENSION_EMBEDDING, TAILLE_PASSAGE } from '../rag.constants';

/** Petit PDF valide d'une page, avec du texte natif. */
function pdfTexte(lignes: string[]): Buffer {
  const contenu = lignes.map((l, i) => `BT /F1 12 Tf 72 ${720 - i * 16} Td (${l}) Tj ET`).join('\n');
  const objets = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${contenu.length} >>\nstream\n${contenu}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const positions: number[] = [];
  objets.forEach((o, i) => {
    positions.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`;
  pdf += positions.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, 'latin1');
}

describe('Segmentation en passages', () => {
  it('ne mélange jamais deux pages dans un même passage', () => {
    const passages = segmenter([
      { page: 1, texte: 'Les épreuves de mathématiques ont lieu le lundi 14 mars à 8 heures.', zone: null },
      { page: 2, texte: 'Les épreuves de français ont lieu le mardi 15 mars à 10 heures.', zone: null },
    ]);
    expect(passages.map((p) => p.page)).toEqual([1, 2]);
    expect(passages.map((p) => p.position)).toEqual([0, 1]);
  });

  it('découpe un long texte en passages de taille raisonnable, avec chevauchement', () => {
    const phrase = 'Le règlement intérieur précise les horaires et les obligations des élèves. ';
    const passages = segmenter([{ page: 1, texte: phrase.repeat(60), zone: null }]);
    expect(passages.length).toBeGreaterThan(2);
    for (const p of passages) expect(p.texte.length).toBeLessThanOrEqual(TAILLE_PASSAGE + 200);
    // Le début d'un passage reprend la fin du précédent
    const finPremier = passages[0].texte.slice(-60).split(' ').slice(-3).join(' ');
    expect(passages[1].texte).toContain(finPremier);
  });

  it('coupe aux fins de phrases', () => {
    const morceaux = couperLongTexte('Première phrase. Deuxième phrase. Troisième phrase.', 25);
    expect(morceaux).toEqual(['Première phrase.', 'Deuxième phrase.', 'Troisième phrase.']);
  });

  it('réunit les zones OCR des blocs d’un passage', () => {
    const [passage] = segmenter([
      { page: 1, texte: 'Bloc du haut avec suffisamment de texte pour un passage.', zone: { x: 0.1, y: 0.1, largeur: 0.3, hauteur: 0.1 } },
      { page: 1, texte: 'Bloc du bas avec suffisamment de texte pour un passage.', zone: { x: 0.2, y: 0.5, largeur: 0.5, hauteur: 0.1 } },
    ]);
    expect(passage.zone).toEqual({ x: 0.1, y: 0.1, largeur: 0.6, hauteur: 0.5 });
  });

  it('détecte la langue dominante', () => {
    expect(detecterLangue('Les élèves de la classe sont attendus dans le hall pour la sortie et le retour.')).toBe('fr');
    expect(detecterLangue('The students of the class are expected in the hall for the trip and the return.')).toBe('en');
    expect(detecterLangue('14 mars')).toBeNull();
  });

  it('nettoie le texte extrait en gardant les paragraphes', () => {
    const texte = nettoyerTexte('Un  mot   coupé en fin de li-\ngne.\n\n\n\nNouveau paragraphe.');
    expect(texte).toBe('Un mot coupé en fin de ligne.\n\nNouveau paragraphe.');
    expect(decouperParagraphes(texte)).toEqual(['Un mot coupé en fin de ligne.', 'Nouveau paragraphe.']);
  });
});

describe('Extraction', () => {
  const ocrInterdit = { reconnaitre: () => Promise.reject(new Error('OCR non attendu')) } as unknown as OcrService;
  const config = { get: () => undefined } as unknown as ConfigService;
  const extraction = new ExtractionService(ocrInterdit, config);

  it('lit le texte natif d’un PDF page par page, sans OCR', async () => {
    const resultat = await extraction.extraire(
      pdfTexte(['Les epreuves de mathematiques ont lieu le lundi 14 mars a 8 heures', 'dans la salle polyvalente du college.']),
      'application/pdf',
    );
    expect(resultat.nbPages).toBe(1);
    expect(resultat.pagesOcr).toBe(0);
    expect(resultat.blocs.map((b) => b.texte).join(' ')).toContain('mathematiques');
    expect(resultat.blocs.every((b) => b.page === 1)).toBe(true);
  });

  it('refuse définitivement un PDF illisible', async () => {
    await expect(extraction.extraire(Buffer.from('%PDF-1.4 corrompu'), 'application/pdf')).rejects.toBeInstanceOf(
      ErreurDefinitive,
    );
  });

  it('refuse définitivement un format inconnu', async () => {
    await expect(extraction.extraire(Buffer.from('x'), 'text/plain')).rejects.toBeInstanceOf(ErreurDefinitive);
  });

  it('lit les dimensions d’une image PNG dans son en-tête', () => {
    const png = Buffer.alloc(24);
    png.writeUInt32BE(0x89504e47, 0);
    png.writeUInt32BE(1224, 16);
    png.writeUInt32BE(1584, 20);
    expect(dimensionsImage(png)).toEqual({ largeur: 1224, hauteur: 1584 });
    expect(dimensionsImage(Buffer.from('rien'))).toBeNull();
  });
});

describe('Embeddings factices', () => {
  const provider = new FacticeEmbeddingProvider();
  const cosinus = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

  it('produit des vecteurs normalisés de la bonne dimension', async () => {
    const [v] = await provider.vectoriserPassages(['Les épreuves de mathématiques']);
    expect(v).toHaveLength(DIMENSION_EMBEDDING);
    expect(cosinus(v, v)).toBeCloseTo(1, 6);
  });

  it('rapproche les textes qui partagent des mots', async () => {
    const question = await provider.vectoriserQuestion('épreuves de mathématiques');
    const [proche, lointain] = await provider.vectoriserPassages([
      'Les épreuves de mathématiques ont lieu lundi',
      'La cantine propose un menu végétarien',
    ]);
    expect(cosinus(question, proche)).toBeGreaterThan(cosinus(question, lointain));
  });

  it('normalise un vecteur', () => {
    expect(normaliser([3, 4])).toEqual([0.6, 0.8]);
  });
});
