import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AuditService } from '../audit.service';
import { CategorieAudit, ResultatAudit } from '../entities/entree-audit.entity';
import {
  EVENEMENTS,
  EvenementAffectation,
  EvenementCitationRefusee,
  EvenementDocument,
  EvenementErreurIndexation,
  EvenementQuestionRefusee,
  EvenementQuotaAlerte,
  EvenementRole,
  EvenementSignalement,
  EvenementUtilisateur,
} from '../../../shared/events/noms-evenements';

// Formes minimales des événements des Écoles et des Espaces (classes de ces modules) : l'audit ne
// dépend d'aucun module, il ne lit que les données des événements.
interface EvenementEcole {
  ecole: { id: string; nom: string };
  auteurId?: string;
  motif?: string;
  modifications?: Record<string, unknown>;
}
interface EvenementEspace {
  espace: { id: string; nom: string; ecole_id: string };
  auteurId?: string;
  modifications?: Record<string, unknown>;
  ancienParentId?: string | null;
  nouveauParentId?: string | null;
}
interface EvenementEspaceSupprime {
  espaceId: string;
  ecoleId: string;
  auteurId?: string;
}

/** Écoute asynchrone : la trace n'allonge jamais la réponse de l'action tracée. */
const ASYNC = { async: true } as const;

/**
 * Transforme les événements métier en lignes d'audit. Chaque module annonce déjà ce qu'il fait
 * (étapes 1 à 8) : l'audit se contente d'écouter, sans qu'aucun module ne le connaisse.
 *
 * Ne sont PAS tracées : les questions des utilisateurs (elles sont dans l'historique des
 * messages, ce ne sont pas des actions d'administration).
 */
@Injectable()
export class AuditEventsListener {
  constructor(private readonly audit: AuditService) {}

  // ---------------------------------------------------------------------------
  // Écoles
  // ---------------------------------------------------------------------------

  @OnEvent(EVENEMENTS.ECOLE_CREEE, ASYNC)
  async ecoleCreee(e: EvenementEcole): Promise<void> {
    await this.ecole(EVENEMENTS.ECOLE_CREEE, e);
  }

  @OnEvent(EVENEMENTS.ECOLE_MODIFIEE, ASYNC)
  async ecoleModifiee(e: EvenementEcole): Promise<void> {
    await this.ecole(EVENEMENTS.ECOLE_MODIFIEE, e);
  }

  @OnEvent(EVENEMENTS.ECOLE_SUSPENDUE, ASYNC)
  async ecoleSuspendue(e: EvenementEcole): Promise<void> {
    await this.ecole(EVENEMENTS.ECOLE_SUSPENDUE, e);
  }

  @OnEvent(EVENEMENTS.ECOLE_DESACTIVEE, ASYNC)
  async ecoleDesactivee(e: EvenementEcole): Promise<void> {
    await this.ecole(EVENEMENTS.ECOLE_DESACTIVEE, e);
  }

  @OnEvent(EVENEMENTS.ECOLE_REACTIVEE, ASYNC)
  async ecoleReactivee(e: EvenementEcole): Promise<void> {
    await this.ecole(EVENEMENTS.ECOLE_REACTIVEE, e);
  }

  private async ecole(action: string, e: EvenementEcole): Promise<void> {
    await this.audit.enregistrer({
      action,
      categorie: CategorieAudit.ECOLES,
      auteurId: e.auteurId ?? null,
      ecoleId: e.ecole?.id ?? null,
      cibleType: 'ecole',
      cibleId: e.ecole?.id ?? null,
      details: { nom: e.ecole?.nom, motif: e.motif, modifications: e.modifications },
    });
  }

  // ---------------------------------------------------------------------------
  // Utilisateurs
  // ---------------------------------------------------------------------------

  @OnEvent(EVENEMENTS.UTILISATEUR_CREE, ASYNC)
  async utilisateurCree(e: EvenementUtilisateur & { hors_domaine?: boolean }): Promise<void> {
    await this.utilisateur(EVENEMENTS.UTILISATEUR_CREE, e, { hors_domaine: e.hors_domaine });
  }

  @OnEvent(EVENEMENTS.UTILISATEUR_MODIFIE, ASYNC)
  async utilisateurModifie(e: EvenementUtilisateur & { changements?: unknown }): Promise<void> {
    await this.utilisateur(EVENEMENTS.UTILISATEUR_MODIFIE, e, { changements: e.changements });
  }

  @OnEvent(EVENEMENTS.UTILISATEUR_SUSPENDU, ASYNC)
  async utilisateurSuspendu(e: EvenementUtilisateur): Promise<void> {
    await this.utilisateur(EVENEMENTS.UTILISATEUR_SUSPENDU, e);
  }

  @OnEvent(EVENEMENTS.UTILISATEUR_REACTIVE, ASYNC)
  async utilisateurReactive(e: EvenementUtilisateur): Promise<void> {
    await this.utilisateur(EVENEMENTS.UTILISATEUR_REACTIVE, e);
  }

  @OnEvent(EVENEMENTS.UTILISATEUR_SUPPRIME, ASYNC)
  async utilisateurSupprime(e: EvenementUtilisateur): Promise<void> {
    await this.utilisateur(EVENEMENTS.UTILISATEUR_SUPPRIME, e);
  }

  @OnEvent(EVENEMENTS.UTILISATEUR_RECHERCHE_EMAIL, ASYNC)
  async rechercheEmail(e: { email: string; trouve: boolean; auteurId: string }): Promise<void> {
    await this.audit.enregistrer({
      action: EVENEMENTS.UTILISATEUR_RECHERCHE_EMAIL,
      categorie: CategorieAudit.UTILISATEURS,
      auteurId: e.auteurId,
      details: { email: e.email, trouve: e.trouve },
    });
  }

  // ---------------------------------------------------------------------------
  // Rôles et affectations
  // ---------------------------------------------------------------------------

  @OnEvent(EVENEMENTS.ROLE_CREE, ASYNC)
  async roleCree(e: EvenementRole): Promise<void> {
    await this.role(EVENEMENTS.ROLE_CREE, e);
  }

  @OnEvent(EVENEMENTS.ROLE_MODIFIE, ASYNC)
  async roleModifie(e: EvenementRole): Promise<void> {
    await this.role(EVENEMENTS.ROLE_MODIFIE, e);
  }

  @OnEvent(EVENEMENTS.ROLE_ARCHIVE, ASYNC)
  async roleArchive(e: EvenementRole): Promise<void> {
    await this.role(EVENEMENTS.ROLE_ARCHIVE, e);
  }

  @OnEvent(EVENEMENTS.ROLE_RESTAURE, ASYNC)
  async roleRestaure(e: EvenementRole): Promise<void> {
    await this.role(EVENEMENTS.ROLE_RESTAURE, e);
  }

  @OnEvent(EVENEMENTS.ROLE_SUPPRIME, ASYNC)
  async roleSupprime(e: EvenementRole): Promise<void> {
    await this.role(EVENEMENTS.ROLE_SUPPRIME, e);
  }

  /** `affectation.audit` : émis par Affectations exprès pour l'audit, à chaque changement. */
  @OnEvent(EVENEMENTS.AFFECTATION_AUDIT, ASYNC)
  async affectation(e: EvenementAffectation): Promise<void> {
    await this.audit.enregistrer({
      action: `affectation.${e.action}`,
      categorie: CategorieAudit.AFFECTATIONS,
      auteurId: e.auteurId ?? null,
      ecoleId: e.ecoleId ?? null,
      cibleType: 'utilisateur',
      cibleId: e.utilisateurId,
      details: { attribution_id: e.attributionId, role_id: e.roleId, espace_ids: e.espaceIds },
    });
  }

  // ---------------------------------------------------------------------------
  // Espaces
  // ---------------------------------------------------------------------------

  @OnEvent(EVENEMENTS.ESPACE_CREE, ASYNC)
  async espaceCree(e: EvenementEspace): Promise<void> {
    await this.espace(EVENEMENTS.ESPACE_CREE, e);
  }

  @OnEvent(EVENEMENTS.ESPACE_MODIFIE, ASYNC)
  async espaceModifie(e: EvenementEspace): Promise<void> {
    await this.espace(EVENEMENTS.ESPACE_MODIFIE, e, { modifications: e.modifications });
  }

  @OnEvent(EVENEMENTS.ESPACE_DEPLACE, ASYNC)
  async espaceDeplace(e: EvenementEspace): Promise<void> {
    await this.espace(EVENEMENTS.ESPACE_DEPLACE, e, {
      ancien_parent_id: e.ancienParentId,
      nouveau_parent_id: e.nouveauParentId,
    });
  }

  @OnEvent(EVENEMENTS.ESPACE_DESACTIVE, ASYNC)
  async espaceDesactive(e: EvenementEspace): Promise<void> {
    await this.espace(EVENEMENTS.ESPACE_DESACTIVE, e);
  }

  @OnEvent(EVENEMENTS.ESPACE_REACTIVE, ASYNC)
  async espaceReactive(e: EvenementEspace): Promise<void> {
    await this.espace(EVENEMENTS.ESPACE_REACTIVE, e);
  }

  @OnEvent(EVENEMENTS.ESPACE_SUPPRIME, ASYNC)
  async espaceSupprime(e: EvenementEspaceSupprime): Promise<void> {
    await this.audit.enregistrer({
      action: EVENEMENTS.ESPACE_SUPPRIME,
      categorie: CategorieAudit.ESPACES,
      auteurId: e.auteurId ?? null,
      ecoleId: e.ecoleId,
      cibleType: 'espace',
      cibleId: e.espaceId,
    });
  }

  // ---------------------------------------------------------------------------
  // Documents et indexation
  // ---------------------------------------------------------------------------

  @OnEvent(EVENEMENTS.DOCUMENT_DEPOSE, ASYNC)
  async documentDepose(e: EvenementDocument): Promise<void> {
    await this.document(EVENEMENTS.DOCUMENT_DEPOSE, e);
  }

  @OnEvent(EVENEMENTS.DOCUMENT_VERSION_REMPLACEE, ASYNC)
  async documentVersion(e: EvenementDocument): Promise<void> {
    await this.document(EVENEMENTS.DOCUMENT_VERSION_REMPLACEE, e);
  }

  @OnEvent(EVENEMENTS.DOCUMENT_MODIFIE, ASYNC)
  async documentModifie(e: EvenementDocument): Promise<void> {
    await this.document(EVENEMENTS.DOCUMENT_MODIFIE, e);
  }

  @OnEvent(EVENEMENTS.DOCUMENT_DEPLACE, ASYNC)
  async documentDeplace(e: EvenementDocument): Promise<void> {
    await this.document(EVENEMENTS.DOCUMENT_DEPLACE, e);
  }

  @OnEvent(EVENEMENTS.DOCUMENT_PUBLIE, ASYNC)
  async documentPublie(e: EvenementDocument): Promise<void> {
    await this.document(EVENEMENTS.DOCUMENT_PUBLIE, e);
  }

  @OnEvent(EVENEMENTS.DOCUMENT_DEPUBLIE, ASYNC)
  async documentDepublie(e: EvenementDocument): Promise<void> {
    await this.document(EVENEMENTS.DOCUMENT_DEPUBLIE, e);
  }

  @OnEvent(EVENEMENTS.DOCUMENT_SUPPRIME, ASYNC)
  async documentSupprime(e: EvenementDocument): Promise<void> {
    await this.document(EVENEMENTS.DOCUMENT_SUPPRIME, e);
  }

  @OnEvent(EVENEMENTS.DOCUMENT_RETRAITEMENT, ASYNC)
  async documentRetraitement(e: EvenementDocument): Promise<void> {
    await this.document(EVENEMENTS.DOCUMENT_RETRAITEMENT, e);
  }

  /** Émis par le Worker : l'audit y est aussi chargé (voir worker.module.ts). */
  @OnEvent(EVENEMENTS.DOCUMENT_INDEXE, ASYNC)
  async documentIndexe(e: { documentId: string; versionId: string; ecoleId: string; passages: number }): Promise<void> {
    await this.audit.enregistrer({
      action: EVENEMENTS.DOCUMENT_INDEXE,
      categorie: CategorieAudit.INDEXATION,
      ecoleId: e.ecoleId,
      cibleType: 'document',
      cibleId: e.documentId,
      details: { version_id: e.versionId, passages: e.passages },
    });
  }

  @OnEvent(EVENEMENTS.DOCUMENT_ERREUR_INDEXATION, ASYNC)
  async documentErreur(e: EvenementErreurIndexation): Promise<void> {
    await this.audit.enregistrer({
      action: EVENEMENTS.DOCUMENT_ERREUR_INDEXATION,
      categorie: CategorieAudit.INDEXATION,
      resultat: ResultatAudit.ECHEC,
      ecoleId: e.ecoleId,
      cibleType: 'document',
      cibleId: e.documentId,
      details: { titre: e.titre, version_id: e.versionId, erreur: e.erreur, definitive: e.definitive },
    });
  }

  // ---------------------------------------------------------------------------
  // Quota, accès refusés, signalements
  // ---------------------------------------------------------------------------

  @OnEvent(EVENEMENTS.QUESTION_REFUSEE, ASYNC)
  async questionRefusee(e: EvenementQuestionRefusee): Promise<void> {
    await this.audit.enregistrer({
      action: EVENEMENTS.QUESTION_REFUSEE,
      categorie: CategorieAudit.QUOTA,
      resultat: ResultatAudit.REFUS,
      auteurId: e.utilisateurId,
      ecoleId: e.ecoleId,
      cibleType: 'message',
      cibleId: e.messageId,
      details: { periode: e.periode, motif: e.motif },
    });
  }

  @OnEvent(EVENEMENTS.QUOTA_ALERTE, ASYNC)
  async quotaAlerte(e: EvenementQuotaAlerte): Promise<void> {
    await this.audit.enregistrer({
      action: EVENEMENTS.QUOTA_ALERTE,
      categorie: CategorieAudit.QUOTA,
      ecoleId: e.ecoleId,
      cibleType: e.portee === 'ecole' ? 'ecole' : 'utilisateur',
      cibleId: e.portee === 'ecole' ? e.ecoleId : e.utilisateurId,
      details: {
        portee: e.portee,
        niveau: e.niveau,
        periode: e.periode,
        utilisees: e.utilisees,
        limite: e.limite,
        pourcentage: e.pourcentage,
      },
    });
  }

  @OnEvent(EVENEMENTS.CITATION_REFUSEE, ASYNC)
  async citationRefusee(e: EvenementCitationRefusee): Promise<void> {
    await this.audit.enregistrer({
      action: EVENEMENTS.CITATION_REFUSEE,
      categorie: CategorieAudit.ACCES,
      resultat: ResultatAudit.REFUS,
      auteurId: e.utilisateurId,
      ecoleId: e.ecoleId,
      cibleType: 'passage',
      cibleId: e.passageId,
      details: { raison: e.raison },
    });
  }

  @OnEvent(EVENEMENTS.SIGNALEMENT_CREE, ASYNC)
  async signalementCree(e: EvenementSignalement): Promise<void> {
    await this.signalement(EVENEMENTS.SIGNALEMENT_CREE, e);
  }

  @OnEvent(EVENEMENTS.SIGNALEMENT_TRAITE, ASYNC)
  async signalementTraite(e: EvenementSignalement): Promise<void> {
    await this.signalement(EVENEMENTS.SIGNALEMENT_TRAITE, e);
  }

  // ---------------------------------------------------------------------------
  // Outils
  // ---------------------------------------------------------------------------

  private async utilisateur(action: string, e: EvenementUtilisateur, details: Record<string, unknown> = {}): Promise<void> {
    await this.audit.enregistrer({
      action,
      categorie: CategorieAudit.UTILISATEURS,
      auteurId: e.auteurId ?? null,
      ecoleId: e.ecole_id,
      cibleType: 'utilisateur',
      cibleId: e.utilisateurId ?? e.id,
      details,
    });
  }

  private async role(action: string, e: EvenementRole): Promise<void> {
    await this.audit.enregistrer({
      action,
      categorie: CategorieAudit.ROLES,
      auteurId: e.auteurId ?? null,
      ecoleId: e.ecoleId,
      cibleType: 'role',
      cibleId: e.roleId,
    });
  }

  private async espace(action: string, e: EvenementEspace, details: Record<string, unknown> = {}): Promise<void> {
    await this.audit.enregistrer({
      action,
      categorie: CategorieAudit.ESPACES,
      auteurId: e.auteurId ?? null,
      ecoleId: e.espace?.ecole_id ?? null,
      cibleType: 'espace',
      cibleId: e.espace?.id ?? null,
      details: { nom: e.espace?.nom, ...details },
    });
  }

  private async document(action: string, e: EvenementDocument): Promise<void> {
    await this.audit.enregistrer({
      action,
      categorie: CategorieAudit.DOCUMENTS,
      auteurId: e.auteurId ?? null,
      ecoleId: e.ecoleId,
      cibleType: 'document',
      cibleId: e.documentId,
      details: {
        titre: e.titre,
        espace_id: e.espaceId,
        ancien_espace_id: e.ancienEspaceId,
        version_id: e.versionId,
        taille_octets: e.tailleOctets,
      },
    });
  }

  private async signalement(action: string, e: EvenementSignalement): Promise<void> {
    await this.audit.enregistrer({
      action,
      categorie: CategorieAudit.SIGNALEMENTS,
      auteurId: e.auteurId,
      ecoleId: e.ecoleId,
      cibleType: 'signalement',
      cibleId: e.signalementId,
      details: { motif: e.motif, statut: e.statut, ancien_statut: e.ancienStatut, message_id: e.messageId },
    });
  }
}
