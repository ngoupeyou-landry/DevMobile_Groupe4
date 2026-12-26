import { classeResultat, detailsAffichables } from './audit';

describe('Journal d’audit : affichage', () => {
  it('n’affiche que les détails renseignés, objets en JSON', () => {
    expect(detailsAffichables({ titre: 'Calendrier', motif: null, espace_ids: [], modifications: { nom: 'A' } })).toEqual([
      { cle: 'titre', valeur: 'Calendrier' },
      { cle: 'modifications', valeur: JSON.stringify({ nom: 'A' }, null, 1) },
    ]);
  });

  it('un refus ou un échec se voit', () => {
    expect(classeResultat('succes')).toBe('ui-badge-success');
    expect(classeResultat('refus')).toBe('ui-badge-warning');
    expect(classeResultat('echec')).toBe('ui-badge-danger');
  });
});
