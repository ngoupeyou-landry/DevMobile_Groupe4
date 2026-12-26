import { Controller, Get, HttpStatus, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PreuveService } from '../preuve/preuve.service';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';

class PreuveDto {
  @ApiProperty() passage_id: string;
  @ApiProperty({ description: 'Faux : « source non disponible » (aucun extrait ni lien)' }) disponible: boolean;
  @ApiPropertyOptional({ enum: ['acces_retire', 'document_supprime', 'document_non_publie'] })
  raison: string | null;
  @ApiProperty() document_id: string;
  @ApiProperty() version_id: string;
  @ApiPropertyOptional() titre_document: string | null;
  @ApiPropertyOptional() numero_version: number | null;
  @ApiPropertyOptional({ description: 'Faux si une version plus récente existe depuis la réponse' })
  version_courante: boolean | null;
  @ApiPropertyOptional() nom_fichier: string | null;
  @ApiPropertyOptional({ description: 'application/pdf ou image/…' }) type_mime: string | null;
  @ApiPropertyOptional() page: number | null;
  @ApiPropertyOptional({ description: 'Zone à surligner sur la page (proportions 0 à 1)' })
  zone: { x: number; y: number; largeur: number; hauteur: number } | null;
  @ApiPropertyOptional() extrait: string | null;
  @ApiPropertyOptional({ description: 'URL signée du fichier, valable 5 minutes' }) url: string | null;
  @ApiPropertyOptional() expire_dans: number | null;
}

/**
 * Ouvrir la preuve d'une citation, depuis le chat ou l'historique (application mobile).
 * Tout compte authentifié peut appeler la route : l'accès est revérifié pour chaque citation.
 */
@ApiTags('rag')
@ApiBearerAuth()
@Controller('rag/citations')
export class CitationsController {
  constructor(private readonly preuves: PreuveService) {}

  @Get(':passageId')
  @Permissions()
  @ApiOperation({ summary: 'Ouvrir la source d’une citation : document, version, page, zone, extrait et lien' })
  @ApiResponse({ status: HttpStatus.OK, type: PreuveDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Citation introuvable' })
  async ouvrir(
    @Param('passageId', ParseUUIDPipe) passageId: string,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<PreuveDto> {
    return this.preuves.ouvrir(passageId, utilisateurId);
  }
}
