import { BadRequestException } from '@nestjs/common';
import {
  detecterType,
  nettoyerNomFichier,
  titreDepuisNom,
  verifierFichier,
} from './fichier.validation';
import { versListeEtiquettes } from '../dto/deposer-document.dto';
import { EtapeTraitement, StatutTraitement, etatAffiche } from '../entities/statuts-document.enum';

const PDF = Buffer.from('%PDF-1.7\n...');
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const HEIC = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypheic'), Buffer.alloc(8)]);

function fichier(buffer: Buffer, nom = 'cours.pdf', mimetype = 'application/pdf') {
  return { buffer, size: buffer.length, originalname: nom, mimetype };
}

describe('Validation des fichiers déposés', () => {
  it('reconnaît les formats acceptés par leurs premiers octets', () => {
    expect(detecterType(PDF)?.typeMime).toBe('application/pdf');
    expect(detecterType(PNG)?.typeMime).toBe('image/png');
    expect(detecterType(JPEG)?.typeMime).toBe('image/jpeg');
    expect(detecterType(HEIC)?.typeMime).toBe('image/heic');
  });

  it('refuse un fichier dont le contenu ne correspond à aucun format, quel que soit son nom', () => {
    const faux = fichier(Buffer.from('MZ exécutable déguisé'), 'notes.pdf', 'application/pdf');
    expect(() => verifierFichier(faux)).toThrow(BadRequestException);
  });

  it('refuse l’absence de fichier', () => {
    expect(() => verifierFichier(undefined)).toThrow(BadRequestException);
  });

  it('utilise le type détecté et calcule une empreinte SHA-256', () => {
    const resultat = verifierFichier(fichier(PNG, 'photo.pdf', 'application/pdf'));
    expect(resultat.typeMime).toBe('image/png');
    expect(resultat.empreinteSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('nettoie le nom de fichier (chemin, caractères de contrôle) sans abîmer les accents', () => {
    expect(nettoyerNomFichier('C:\\Users\\x\\Règlement.pdf', 'pdf')).toBe('Règlement.pdf');
    expect(nettoyerNomFichier('../../etc/passwd', 'pdf')).toBe('passwd');
    expect(nettoyerNomFichier('', 'pdf')).toBe('document.pdf');
    // Nom UTF-8 reçu décodé en latin1
    expect(nettoyerNomFichier(Buffer.from('Calendrier été.pdf', 'utf8').toString('latin1'), 'pdf')).toBe(
      'Calendrier été.pdf',
    );
  });

  it('propose un titre à partir du nom de fichier', () => {
    expect(titreDepuisNom('calendrier_des-examens.pdf')).toBe('calendrier des examens');
  });

  it('accepte les étiquettes en liste JSON ou séparées par des virgules', () => {
    expect(versListeEtiquettes('["maths", "examens"]')).toEqual(['maths', 'examens']);
    expect(versListeEtiquettes('maths, examens, maths')).toEqual(['maths', 'examens']);
    expect(versListeEtiquettes('')).toBeUndefined();
  });

  it('traduit le statut technique en l’un des six états visibles', () => {
    expect(etatAffiche(StatutTraitement.EN_ATTENTE, null)).toBe('en_attente');
    expect(etatAffiche(StatutTraitement.EN_COURS, EtapeTraitement.SEGMENTATION)).toBe('segmentation');
    expect(etatAffiche(StatutTraitement.DISPONIBLE, null)).toBe('disponible');
    expect(etatAffiche(StatutTraitement.ERREUR_DEFINITIVE, null)).toBe('erreur');
  });
});
