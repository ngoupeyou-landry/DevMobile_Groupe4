import { ForbiddenException, Injectable } from '@nestjs/common';
import { UtilisateursService } from '../utilisateurs';
import { AuditRepository } from './audit.repository';
import { calculerEmpreinte } from './empreinte';
import { libelleAction } from './catalogue';
import { EntreeAudit } from './entities/entree-audit.entity';
import { EntreeAuditDto, PaginatedAuditDto, QueryAuditDto, VerificationAuditDto } from './dto/audit.dto';
import { PerimetreAppelant, ecolesSupervisees } from '../../shared/acces/perimetre';

const TAILLE_LOT_VERIFICATION = 1000;

/**
 * Consultation du journal (portail). Un Administrateur école ne lit que les entrées de SON école ;
 * l'Administrateur plateforme lit tout, y compris les actions sans école (portée plateforme).
 */
@Injectable()
export class AuditLectureService {
  constructor(
    private readonly repository: AuditRepository,
    private readonly utilisateurs: UtilisateursService,
  ) {}

  async lister(query: QueryAuditDto, perimetre: PerimetreAppelant): Promise<PaginatedAuditDto> {
    const page = query.page || 1;
    const limite = query.limit || 20;
    const [entrees, total] = await this.repository.lister({
      ecoleIds: ecolesSupervisees(perimetre),
      ecoleId: query.ecole_id,
      categorie: query.categorie,
      resultat: query.resultat,
      auteurId: query.auteur_id,
      cibleId: query.cible_id,
      recherche: query.recherche,
      dateMin: query.date_min,
      dateMax: query.date_max,
      page,
      limite,
    });
    const auteurs = await this.utilisateurs.resumesParIds(entrees.map((e) => e.auteur_id).filter((id): id is string => !!id));
    return {
      data: entrees.map((e) => versDto(e, auteurs)),
      total,
      page,
      limit: limite,
      totalPages: Math.ceil(total / limite) || 1,
    };
  }

  /**
   * Recalcule toute la chaîne d'empreintes. Une entrée modifiée en contournant le déclencheur
   * (accès direct à la base) ne correspond plus à son empreinte : la rupture est signalée.
   * Réservé à l'Administrateur plateforme (la chaîne couvre toutes les écoles).
   */
  async verifier(perimetre: PerimetreAppelant): Promise<VerificationAuditDto> {
    if (!perimetre.estAdminPlateforme) {
      throw new ForbiddenException('Réservé à l’administrateur de plateforme.');
    }
    let precedente: string | null = null;
    let dernierId = '0';
    let nb = 0;
    for (;;) {
      const lot = await this.repository.lot(dernierId, TAILLE_LOT_VERIFICATION);
      if (lot.length === 0) break;
      for (const entree of lot) {
        nb++;
        const attendue = calculerEmpreinte(entree, entree.empreinte_precedente);
        if (entree.empreinte_precedente !== precedente || attendue !== entree.empreinte) {
          return { valide: false, nb_entrees: nb, premiere_rupture: entree.id, verifie_a: new Date() };
        }
        precedente = entree.empreinte;
      }
      dernierId = lot[lot.length - 1].id;
    }
    return { valide: true, nb_entrees: nb, premiere_rupture: null, verifie_a: new Date() };
  }
}

function versDto(e: EntreeAudit, auteurs: Map<string, { nom_complet: string; email: string }>): EntreeAuditDto {
  const auteur = e.auteur_id ? auteurs.get(e.auteur_id) : undefined;
  return {
    id: e.id,
    cree_a: e.cree_a,
    action: e.action,
    libelle: libelleAction(e.action),
    categorie: e.categorie,
    resultat: e.resultat,
    auteur: e.auteur_id
      ? { id: e.auteur_id, nom_complet: auteur?.nom_complet ?? null, email: auteur?.email ?? null }
      : null,
    ecole_id: e.ecole_id,
    cible_type: e.cible_type,
    cible_id: e.cible_id,
    details: e.details,
  };
}
