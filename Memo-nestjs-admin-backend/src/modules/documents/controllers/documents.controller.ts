import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DocumentsService } from '../documents.service';
import {
  ChangerPublicationDto,
  DeplacerDocumentDto,
  DeposerDocumentDto,
  ModifierDocumentDto,
  NouvelleVersionDto,
} from '../dto/deposer-document.dto';
import { QueryDocumentDto } from '../dto/query-document.dto';
import {
  DocumentResponseDto,
  PaginatedDocumentsResponseDto,
  StatistiquesDocumentsDto,
  UrlSigneeDto,
} from '../dto/document-response.dto';
import { FichierTeleverse, TAILLE_MAX_FICHIER_OCTETS } from '../services/fichier.validation';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

/** Fichier gardé en mémoire le temps de le vérifier et de l'envoyer à Storage. */
const ENVOI_FICHIER = FileInterceptor('fichier', {
  limits: { fileSize: TAILLE_MAX_FICHIER_OCTETS, files: 1 },
});

const SCHEMA_FICHIER = {
  fichier: { type: 'string', format: 'binary', description: 'PDF, JPEG, PNG ou HEIC (50 Mo au maximum)' },
};

/**
 * Lecture : documents des écoles administrées et des espaces où l'on peut alimenter.
 * Écriture : `alimenter` sur l'espace du document (vérifié par le service, sans héritage).
 */
@ApiTags('documents')
@ApiBearerAuth()
@Permissions(Permission.ALIMENTER)
@Controller('documents')
export class DocumentsController {
  constructor(private readonly service: DocumentsService) {}

  @Get()
  @Permissions()
  @ApiOperation({ summary: 'Lister les documents visibles (filtres et pagination)' })
  @ApiResponse({ status: HttpStatus.OK, type: PaginatedDocumentsResponseDto })
  async lister(
    @Query() query: QueryDocumentDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<PaginatedDocumentsResponseDto> {
    return this.service.lister(query, perimetre);
  }

  @Get('statistiques')
  @Permissions()
  @ApiOperation({ summary: 'Nombre de documents par état de traitement' })
  @ApiResponse({ status: HttpStatus.OK, type: StatistiquesDocumentsDto })
  async statistiques(@Perimetre() perimetre: PerimetreAppelant): Promise<StatistiquesDocumentsDto> {
    return this.service.statistiques(perimetre);
  }

  @Get(':id')
  @Permissions()
  @ApiOperation({ summary: 'Détail d’un document et de ses versions' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.OK, type: DocumentResponseDto })
  async trouver(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    return this.service.trouverParId(id, perimetre);
  }

  @Get(':id/versions/:versionId/url')
  @Permissions()
  @ApiOperation({ summary: 'URL de téléchargement de courte durée (5 minutes)' })
  @ApiResponse({ status: HttpStatus.OK, type: UrlSigneeDto })
  async url(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<UrlSigneeDto> {
    return this.service.urlVersion(id, versionId, perimetre);
  }

  @Post()
  @UseInterceptors(ENVOI_FICHIER)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['fichier', 'espace_id'],
      properties: {
        ...SCHEMA_FICHIER,
        espace_id: { type: 'string', format: 'uuid' },
        titre: { type: 'string' },
        description: { type: 'string' },
        auteur: { type: 'string' },
        date_document: { type: 'string', format: 'date' },
        tags: { type: 'string', description: 'Séparées par des virgules' },
        statut_publication: { type: 'string', enum: ['brouillon', 'publie', 'archive'] },
      },
    },
  })
  @ApiOperation({ summary: 'Déposer un document (il est ensuite indexé en tâche de fond)' })
  @ApiResponse({ status: HttpStatus.CREATED, type: DocumentResponseDto })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Format non pris en charge ou espace inactif' })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'Pas de permission « Alimenter » sur l’espace' })
  @ApiResponse({ status: HttpStatus.PAYLOAD_TOO_LARGE, description: 'Fichier trop volumineux' })
  async deposer(
    @UploadedFile() fichier: FichierTeleverse,
    @Body() dto: DeposerDocumentDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    return this.service.deposer(fichier, dto, perimetre);
  }

  @Post(':id/versions')
  @UseInterceptors(ENVOI_FICHIER)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['fichier'],
      properties: { ...SCHEMA_FICHIER, commentaire: { type: 'string' } },
    },
  })
  @ApiOperation({ summary: 'Déposer une nouvelle version (l’ancienne reste interrogeable jusqu’à l’indexation)' })
  @ApiResponse({ status: HttpStatus.CREATED, type: DocumentResponseDto })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Fichier identique à la version actuelle' })
  async ajouterVersion(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() fichier: FichierTeleverse,
    @Body() dto: NouvelleVersionDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    return this.service.ajouterVersion(id, fichier, dto, perimetre);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Modifier les métadonnées (titre, auteur, date, étiquettes…)' })
  @ApiResponse({ status: HttpStatus.OK, type: DocumentResponseDto })
  async modifier(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ModifierDocumentDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    return this.service.modifier(id, dto, perimetre);
  }

  @Patch(':id/publication')
  @ApiOperation({ summary: 'Publier, repasser en brouillon ou archiver (seul un document publié est interrogeable)' })
  @ApiResponse({ status: HttpStatus.OK, type: DocumentResponseDto })
  async changerPublication(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangerPublicationDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    return this.service.changerPublication(id, dto.statut_publication, perimetre);
  }

  @Patch(':id/deplacer')
  @ApiOperation({ summary: 'Déplacer vers un autre espace de la même école' })
  @ApiResponse({ status: HttpStatus.OK, type: DocumentResponseDto })
  async deplacer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeplacerDocumentDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    return this.service.deplacer(id, dto.espace_id, perimetre);
  }

  @Post(':id/reessayer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Relancer le traitement d’un document en erreur' })
  @ApiResponse({ status: HttpStatus.OK, type: DocumentResponseDto })
  async reessayer(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<DocumentResponseDto> {
    return this.service.reessayer(id, perimetre);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un document (suppression logique, plus interrogeable)' })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Document supprimé' })
  async supprimer(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<void> {
    return this.service.supprimer(id, perimetre);
  }
}
