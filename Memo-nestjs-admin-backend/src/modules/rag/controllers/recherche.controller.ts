import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { RechercheService } from '../retrieval/recherche.service';
import { RechercheDto, ResultatRechercheDto } from '../dto/recherche.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';

const MESSAGES: Record<string, string | null> = {
  ok: null,
  aucun_espace: 'Vous n’avez accès à aucun espace documentaire : aucune source ne peut être consultée.',
  preuve_insuffisante: 'Aucun passage suffisamment pertinent n’a été trouvé dans les documents auxquels vous avez accès.',
};

/**
 * Recherche dans le corpus, sans rédaction (README RAG, 6.4). Elle sert aussi à tester la
 * recherche filtrée par les droits depuis Swagger, avant que le chat existe.
 * Exige `interroger` sur au moins un espace ; les droits précis sont appliqués dans la requête.
 */
@ApiTags('rag')
@ApiBearerAuth()
@Permissions(Permission.INTERROGER)
@Controller('rag')
export class RechercheController {
  constructor(private readonly recherche: RechercheService) {}

  @Post('recherche')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rechercher des passages dans les documents accessibles (sans rédaction)' })
  @ApiResponse({ status: HttpStatus.OK, type: ResultatRechercheDto })
  @ApiResponse({ status: HttpStatus.SERVICE_UNAVAILABLE, description: 'Service d’embeddings indisponible ou non configuré' })
  async rechercher(
    @Body() dto: RechercheDto,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<ResultatRechercheDto> {
    const r = await this.recherche.rechercher(utilisateurId, dto.question, dto.limite, {
      espaceIds: dto.espace_ids,
      tags: dto.tags,
      auteur: dto.auteur,
      dateMin: dto.date_min,
      dateMax: dto.date_max,
    });
    return {
      statut: r.statut,
      message: MESSAGES[r.statut],
      passages: r.passages.map((p) => ({
        id: p.id,
        document_id: p.documentId,
        version_id: p.versionId,
        espace_id: p.espaceId,
        titre_document: p.titreDocument,
        numero_version: p.numeroVersion,
        page: p.page,
        zone: p.zone,
        extrait: p.contenu,
        similarite: p.similarite,
        trouve_par: p.trouvePar,
      })),
      reranker: r.reranker,
      duree_ms: r.dureeMs,
    };
  }
}
