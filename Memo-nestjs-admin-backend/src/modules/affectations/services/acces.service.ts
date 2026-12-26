import { Injectable, NotFoundException } from '@nestjs/common';
import { AffectationRepository } from '../repositories/affectation.repository';
import { StatutAffectation } from '../entities/attribution.entity';
import { ProfilUtilisateurPortRegistre } from './profil-utilisateur.port';
import { EspaceAccessibleDto } from '../dto/attribution-response.dto';
import { CodeSystemeRole } from '../../roles';
import { EspacesDocumentairesService } from '../../espaces-documentaires';
import {
  PerimetreAppelant,
  ResolveurPerimetre,
  peutDansEcole,
} from '../../../shared/acces/perimetre';
import { Permission } from '../../../shared/enums/permission.enum';

/**
 * Point d'entrée unique du contrôle d'accès (document d'interaction, 4.3).
 *
 * - `resoudre` : périmètre d'administration de l'appelant (garde des routes, `/auth/me`).
 * - `findAccessibleEspaceIds` : liste des espaces que le Chat RAG peut interroger pour une
 *   personne, calculée AVANT la recherche.
 *
 * Seules les affectations et l'état des espaces sont lus : jamais les rôles.
 * Aucun cache ici : chaque appel relit l'état courant. Le Chat RAG peut mettre le résultat en
 * cache par utilisateur, à invalider sur les événements `affectation.*`, `espace.*` et `ecole.*`.
 */
@Injectable()
export class AccesService implements ResolveurPerimetre {
  constructor(
    private readonly repository: AffectationRepository,
    private readonly profils: ProfilUtilisateurPortRegistre,
    private readonly espacesService: EspacesDocumentairesService,
  ) {}

  async resoudre(utilisateurId: string): Promise<PerimetreAppelant | null> {
    const profil = await this.profils.obtenirProfil(utilisateurId);
    if (!profil || profil.supprime || profil.statut !== 'actif') {
      return null;
    }

    const [lignes, attributions] = await Promise.all([
      this.repository.lignesActivesDe(utilisateurId),
      this.repository.attributionsDe(utilisateurId, [StatutAffectation.ACTIVE]),
    ]);

    const permissions = new Set<string>();
    const parEcole: Record<string, Set<string>> = {};
    for (const ligne of lignes) {
      permissions.add(ligne.permission_code);
      if (ligne.ecole_id) {
        (parEcole[ligne.ecole_id] ??= new Set()).add(ligne.permission_code);
      }
    }

    return {
      utilisateurId,
      ecoleRattachementId: profil.ecole_id,
      estAdminPlateforme: attributions.some((a) => a.role_code_systeme === CodeSystemeRole.ADMIN_PLATEFORME),
      ecolesAdministrees: attributions
        .filter((a) => a.role_code_systeme === CodeSystemeRole.ADMIN_ECOLE && a.ecole_id)
        .map((a) => a.ecole_id as string),
      permissions: [...permissions].sort(),
      permissionsParEcole: Object.fromEntries(
        Object.entries(parEcole).map(([ecoleId, codes]) => [ecoleId, [...codes].sort()]),
      ),
    };
  }

  /**
   * Où une personne possède une permission de portée espace, SANS héritage par l'arbre
   * (ex. : `alimenter` ne se propage pas aux espaces parents) :
   * - `toutes` : partout (permission de portée plateforme, sans espace) ;
   * - `ecoles` : écoles entières, pour un Administrateur école qui a la permission ;
   * - `espaces` : espaces affectés directement.
   */
  async porteePermission(
    utilisateurId: string,
    code: string,
  ): Promise<{ toutes: boolean; ecoles: string[]; espaces: string[] }> {
    const vide = { toutes: false, ecoles: [], espaces: [] };
    const profil = await this.profils.obtenirProfil(utilisateurId);
    if (!profil || profil.supprime || profil.statut !== 'actif') return vide;

    const lignes = (await this.repository.lignesActivesDe(utilisateurId)).filter(
      (l) => l.permission_code === code,
    );
    if (lignes.length === 0) return vide;
    if (lignes.some((l) => l.espace_id === null)) {
      return { toutes: true, ecoles: [], espaces: [] };
    }
    const attributions = await this.repository.attributionsDe(utilisateurId, [StatutAffectation.ACTIVE]);
    const ecoles = attributions
      .filter((a) => a.role_code_systeme === CodeSystemeRole.ADMIN_ECOLE && a.ecole_id)
      .map((a) => a.ecole_id as string)
      .filter((ecoleId) => lignes.some((l) => l.ecole_id === ecoleId));
    return {
      toutes: false,
      ecoles: [...new Set(ecoles)],
      espaces: [...new Set(lignes.map((l) => l.espace_id as string))],
    };
  }

  /** La personne possède-t-elle cette permission sur cet espace précis (sans héritage) ? */
  async peutSurEspace(
    utilisateurId: string,
    code: string,
    espace: { id: string; ecole_id: string },
  ): Promise<boolean> {
    const portee = await this.porteePermission(utilisateurId, code);
    return portee.toutes || portee.ecoles.includes(espace.ecole_id) || portee.espaces.includes(espace.id);
  }

  /**
   * Espaces qu'une personne peut interroger :
   *   (espaces affectés avec `interroger`) ∪ (leurs ancêtres)
   *   ∪ (tous les espaces de son école si elle est Administrateur école avec `interroger`)
   *   ∪ (tous les espaces si elle est Administrateur plateforme avec `interroger`)
   * limités aux espaces actifs d'écoles actives. Seule `interroger` remonte vers les parents.
   */
  async findAccessibleEspaceIds(utilisateurId: string): Promise<string[]> {
    const profil = await this.profils.obtenirProfil(utilisateurId);
    if (!profil || profil.supprime || profil.statut !== 'actif') {
      return [];
    }

    const lignes = (await this.repository.lignesActivesDe(utilisateurId)).filter(
      (l) => l.permission_code === Permission.INTERROGER,
    );
    if (lignes.length === 0) return [];

    // Permission de portée plateforme (sans espace) : toutes les écoles
    if (lignes.some((l) => l.espace_id === null)) {
      return this.espacesService.idsActifsDesEcoles(null);
    }

    const attributions = await this.repository.attributionsDe(utilisateurId, [StatutAffectation.ACTIVE]);
    const ecolesAdministrees = attributions
      .filter((a) => a.role_code_systeme === CodeSystemeRole.ADMIN_ECOLE && a.ecole_id)
      .map((a) => a.ecole_id as string)
      .filter((ecoleId) => lignes.some((l) => l.ecole_id === ecoleId));

    const [avecAncetres, ecolesEntieres] = await Promise.all([
      this.espacesService.idsAvecAncetres(lignes.map((l) => l.espace_id as string)),
      this.espacesService.idsActifsDesEcoles(ecolesAdministrees),
    ]);
    return [...new Set([...avecAncetres, ...ecolesEntieres])];
  }

  /**
   * Espaces accessibles d'une personne, avec leur nom, pour l'affichage dans le portail.
   * Réservé à un administrateur qui gère les utilisateurs de son école de rattachement.
   */
  async espacesAccessiblesDetail(
    utilisateurId: string,
    perimetre: PerimetreAppelant,
  ): Promise<EspaceAccessibleDto[]> {
    const profil = await this.profils.obtenirProfil(utilisateurId);
    if (
      !profil ||
      profil.supprime ||
      !peutDansEcole(perimetre, Permission.GERER_UTILISATEURS, profil.ecole_id)
    ) {
      throw new NotFoundException('Utilisateur introuvable');
    }
    return this.detailler(utilisateurId);
  }

  /** Espaces accessibles de l'utilisateur connecté. */
  async mesEspacesAccessibles(utilisateurId: string): Promise<EspaceAccessibleDto[]> {
    return this.detailler(utilisateurId);
  }

  private async detailler(utilisateurId: string): Promise<EspaceAccessibleDto[]> {
    const ids = await this.findAccessibleEspaceIds(utilisateurId);
    const directs = new Set(
      (await this.repository.lignesActivesDe(utilisateurId))
        .filter((l) => l.permission_code === Permission.INTERROGER && l.espace_id)
        .map((l) => l.espace_id as string),
    );
    const resumes = await this.espacesService.trouverResumes(ids);
    return resumes
      .map((e) => ({
        id: e.id,
        nom: e.nom,
        ecole_id: e.ecole_id,
        ecole_nom: e.ecole_nom,
        parent_id: e.parent_id,
        role_systeme: e.role_systeme,
        origine: (directs.has(e.id) ? 'directe' : 'heritee') as 'directe' | 'heritee',
      }))
      .sort((a, b) => (a.ecole_nom ?? '').localeCompare(b.ecole_nom ?? '') || a.nom.localeCompare(b.nom));
  }
}
