import { NotFoundException } from '@nestjs/common';
import {
  PerimetreAppelant,
  aPermission,
  ecolesPour,
  ecolesVisibles,
  exigerDansEcole,
  peutDansEcole,
} from './perimetre';
import { PERMISSIONS_ADMINISTRATION } from '../enums/permission.enum';

const ECOLE_A = 'ecole-a';
const ECOLE_B = 'ecole-b';

function perimetre(partiel: Partial<PerimetreAppelant>): PerimetreAppelant {
  return {
    utilisateurId: 'u1',
    ecoleRattachementId: ECOLE_A,
    estAdminPlateforme: false,
    ecolesAdministrees: [],
    permissions: [],
    permissionsParEcole: {},
    ...partiel,
  };
}

describe('Périmètre de l’appelant', () => {
  const adminPlateforme = perimetre({
    estAdminPlateforme: true,
    permissions: ['gerer_ecoles', 'gerer_utilisateurs', 'interroger'],
  });

  const adminEcoleA = perimetre({
    ecolesAdministrees: [ECOLE_A],
    permissions: ['gerer_espaces', 'gerer_utilisateurs', 'interroger'],
    permissionsParEcole: { [ECOLE_A]: ['gerer_espaces', 'gerer_utilisateurs', 'interroger'] },
  });

  const personnelAvecRoleDansB = perimetre({
    permissions: ['interroger', 'gerer_roles'],
    permissionsParEcole: { [ECOLE_A]: ['interroger'], [ECOLE_B]: ['gerer_roles'] },
  });

  it('l’administrateur de plateforme voit toutes les écoles (null)', () => {
    expect(ecolesPour(adminPlateforme, 'gerer_utilisateurs')).toBeNull();
    expect(ecolesVisibles(adminPlateforme, PERMISSIONS_ADMINISTRATION)).toBeNull();
    expect(peutDansEcole(adminPlateforme, 'gerer_utilisateurs', ECOLE_B)).toBe(true);
  });

  it('une permission retirée à l’administrateur de plateforme ne lui est pas rendue', () => {
    expect(aPermission(adminPlateforme, 'gerer_roles')).toBe(false);
    expect(ecolesPour(adminPlateforme, 'gerer_roles')).toEqual([]);
  });

  it('l’administrateur d’école est limité à son école', () => {
    expect(ecolesPour(adminEcoleA, 'gerer_utilisateurs')).toEqual([ECOLE_A]);
    expect(peutDansEcole(adminEcoleA, 'gerer_utilisateurs', ECOLE_B)).toBe(false);
    expect(ecolesVisibles(adminEcoleA, PERMISSIONS_ADMINISTRATION)).toEqual([ECOLE_A]);
  });

  it('les permissions sont rangées par école (rôle dans une autre école)', () => {
    expect(ecolesPour(personnelAvecRoleDansB, 'gerer_roles')).toEqual([ECOLE_B]);
    expect(peutDansEcole(personnelAvecRoleDansB, 'gerer_roles', ECOLE_A)).toBe(false);
    // « interroger » n'est pas une permission d'administration : l'école A n'est pas visible au portail
    expect(ecolesVisibles(personnelAvecRoleDansB, PERMISSIONS_ADMINISTRATION)).toEqual([ECOLE_B]);
  });

  it('une ressource hors périmètre renvoie 404 et non 403', () => {
    expect(() => exigerDansEcole(adminEcoleA, 'gerer_espaces', ECOLE_B)).toThrow(NotFoundException);
    expect(() => exigerDansEcole(adminEcoleA, 'gerer_espaces', ECOLE_A)).not.toThrow();
  });

  it('une ressource sans école n’est accessible qu’à la plateforme', () => {
    expect(peutDansEcole(adminEcoleA, 'gerer_espaces', null)).toBe(false);
  });
});
