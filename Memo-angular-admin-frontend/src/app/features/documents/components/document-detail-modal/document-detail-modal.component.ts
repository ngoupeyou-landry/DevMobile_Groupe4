import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpEventType } from '@angular/common/http';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { EspaceOption } from '@core/models/referentiels';
import { ConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { ToastService } from '@shared/ui/toast/toast.service';
import { DateFormatPipe } from '@shared/pipes/date-format.pipe';
import { DocumentsApiService } from '../../services/documents-api.service';
import {
  DocumentItem,
  EtatTraitement,
  FORMATS_ACCEPTES,
  LIBELLES_ETAT,
  LIBELLES_PUBLICATION,
  StatutPublication,
  TAILLE_MAX_OCTETS,
  classeEtat,
  estEnTraitement,
  formaterTaille,
} from '../../models/document';

/** Résultat renvoyé à la page : a-t-on modifié ou supprimé le document ? */
export type ResultatDetailDocument = 'modifie' | 'supprime' | null;

/**
 * Fiche d'un document : métadonnées, publication, espace, versions (téléchargement, nouvelle
 * version, état de traitement), relance après erreur et suppression.
 * En lecture seule sans la permission « Alimenter » sur l'espace du document.
 */
@Component({
  selector: 'app-document-detail-modal',
  imports: [FormsModule, DateFormatPipe],
  host: { class: 'ui-modal ui-modal-large' },
  template: `
    <div class="ui-modal-header">
      <div>
        <h2>{{ document().titre }}</h2>
        <p>{{ document().ecole.nom }} — {{ document().espace.nom }}</p>
      </div>
      <button type="button" class="ui-modal-close" (click)="fermer()" aria-label="Fermer">&times;</button>
    </div>

    <div class="ui-modal-body">
      @if (!document().peut_modifier) {
        <p class="ui-alert ui-alert-info">Lecture seule : la permission « Alimenter » sur cet espace est nécessaire pour modifier.</p>
      }

      <div class="etat">
        <span [class]="'ui-badge ' + classe(etatCourant())">{{ libelleEtat(etatCourant()) }}</span>
        <span class="ui-badge ui-badge-neutral">{{ libellePublication(document().statut_publication) }}</span>
        @if (document().version_active_numero) {
          <span class="ui-muted">Version interrogeable : v{{ document().version_active_numero }}</span>
        } @else {
          <span class="ui-muted">Pas encore interrogeable</span>
        }
        @if (etatCourant() === 'erreur' && document().peut_modifier) {
          <button type="button" class="ui-btn ui-btn-secondary ui-btn-sm" (click)="reessayer()" [disabled]="occupe()">Réessayer</button>
        }
      </div>
      @if (document().version_courante?.derniere_erreur; as erreur) {
        <p class="ui-alert ui-alert-warning">Dernière erreur : {{ erreur }}</p>
      }

      <h3 class="ui-section-title">Informations</h3>
      <form class="ui-grid-2" (ngSubmit)="enregistrer()">
        <div class="ui-field ui-span-2">
          <label class="ui-label" for="m-titre">Titre</label>
          <input id="m-titre" name="titre" class="ui-input" [ngModel]="titre()" (ngModelChange)="titre.set($event)" [disabled]="!document().peut_modifier" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="m-auteur">Auteur</label>
          <input id="m-auteur" name="auteur" class="ui-input" [ngModel]="auteur()" (ngModelChange)="auteur.set($event)" [disabled]="!document().peut_modifier" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="m-date">Date du document</label>
          <input id="m-date" name="date" type="date" class="ui-input" [ngModel]="dateDocument()" (ngModelChange)="dateDocument.set($event)" [disabled]="!document().peut_modifier" />
        </div>
        <div class="ui-field ui-span-2">
          <label class="ui-label" for="m-tags">Étiquettes</label>
          <input id="m-tags" name="tags" class="ui-input" [ngModel]="tags()" (ngModelChange)="tags.set($event)" [disabled]="!document().peut_modifier" />
        </div>
        <div class="ui-field ui-span-2">
          <label class="ui-label" for="m-description">Description</label>
          <textarea id="m-description" name="description" class="ui-textarea" rows="2" [ngModel]="description()" (ngModelChange)="description.set($event)" [disabled]="!document().peut_modifier"></textarea>
        </div>
        @if (document().peut_modifier) {
          <div class="ui-span-2 droite">
            <button type="submit" class="ui-btn ui-btn-primary ui-btn-sm" [disabled]="occupe() || !titre().trim()">Enregistrer les informations</button>
          </div>
        }
      </form>

      @if (document().peut_modifier) {
        <div class="ui-grid-2">
          <div class="ui-field">
            <label class="ui-label" for="m-publication">Publication</label>
            <select id="m-publication" class="ui-select" [ngModel]="document().statut_publication" (ngModelChange)="changerPublication($event)" [disabled]="occupe()">
              <option value="publie">Publié</option>
              <option value="brouillon">Brouillon</option>
              <option value="archive">Archivé</option>
            </select>
            <p class="ui-help">Seul un document publié est interrogeable par le chat.</p>
          </div>
          <div class="ui-field">
            <label class="ui-label" for="m-espace">Déplacer vers un autre espace</label>
            <select id="m-espace" class="ui-select" [ngModel]="document().espace.id" (ngModelChange)="deplacer($event)" [disabled]="occupe()">
              @for (espace of espaces(); track espace.id) {
                <option [value]="espace.id" [disabled]="espace.statut !== 'actif'">{{ espace.nom }}</option>
              }
            </select>
            <p class="ui-help">Même école uniquement. Les droits d’accès suivent le nouvel espace.</p>
          </div>
        </div>
      }

      <h3 class="ui-section-title">Versions</h3>
      <div class="ui-table-wrap">
        <table class="ui-table">
          <thead>
            <tr>
              <th scope="col">Version</th>
              <th scope="col">Fichier</th>
              <th scope="col">État</th>
              <th scope="col">Déposée le</th>
              <th scope="col"><span class="visually-hidden">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            @for (v of document().versions ?? []; track v.id) {
              <tr>
                <td>
                  v{{ v.numero }}
                  @if (v.active) {
                    <span class="ui-badge ui-badge-success">Interrogeable</span>
                  }
                </td>
                <td>
                  {{ v.nom_fichier }}
                  <div class="ui-muted">{{ taille(v.taille_octets) }}{{ v.commentaire ? ' — ' + v.commentaire : '' }}</div>
                </td>
                <td>
                  @if (v.statut_traitement === 'annulee') {
                    <span class="ui-badge ui-badge-neutral">Remplacée</span>
                  } @else {
                    <span [class]="'ui-badge ' + classe(v.etat)">{{ libelleEtat(v.etat) }}</span>
                  }
                </td>
                <td class="ui-muted">{{ v.cree_a | dateFormat }}</td>
                <td>
                  <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="telecharger(v.id)">Ouvrir</button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>

      @if (document().peut_modifier) {
        <form class="nouvelle-version" (ngSubmit)="envoyerVersion()">
          <label class="ui-label" for="m-version">Déposer une nouvelle version</label>
          <p class="ui-help">L’ancienne version reste interrogeable jusqu’à ce que la nouvelle soit indexée.</p>
          <div class="ligne">
            <input id="m-version" type="file" class="ui-input" [accept]="formats" (change)="choisirVersion($event)" />
            <input class="ui-input" name="commentaire" placeholder="Ce qui change (facultatif)" [ngModel]="commentaire()" (ngModelChange)="commentaire.set($event)" />
            <button type="submit" class="ui-btn ui-btn-secondary" [disabled]="!nouveauFichier() || occupe()">
              {{ progression() !== null ? progression() + ' %' : 'Envoyer' }}
            </button>
          </div>
        </form>
      }
    </div>

    <div class="ui-modal-footer">
      @if (document().peut_modifier) {
        <button type="button" class="ui-btn ui-btn-danger" (click)="supprimer()" [disabled]="occupe()">Supprimer</button>
      }
      <button type="button" class="ui-btn ui-btn-secondary" (click)="fermer()">Fermer</button>
    </div>
  `,
  styles: `
    .etat {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      align-items: center;
    }

    .droite {
      display: flex;
      justify-content: flex-end;
    }

    .nouvelle-version {
      display: flex;
      flex-direction: column;
      gap: 0.35rem;
    }

    .ligne {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;

      .ui-input {
        flex: 1;
        min-width: 180px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentDetailModalComponent implements OnInit {
  private readonly donnees = inject<DocumentItem>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<ResultatDetailDocument>>(DialogRef);
  private readonly api = inject(DocumentsApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly confirmation = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly formats = FORMATS_ACCEPTES;
  protected readonly document = signal<DocumentItem>(this.donnees);
  protected readonly espaces = signal<EspaceOption[]>([]);
  protected readonly occupe = signal(false);
  protected readonly titre = signal('');
  protected readonly auteur = signal('');
  protected readonly dateDocument = signal('');
  protected readonly tags = signal('');
  protected readonly description = signal('');
  protected readonly nouveauFichier = signal<File | null>(null);
  protected readonly commentaire = signal('');
  protected readonly progression = signal<number | null>(null);

  protected readonly etatCourant = computed<EtatTraitement>(
    () => this.document().version_courante?.etat ?? 'en_attente',
  );

  private modifie = false;
  private minuterie: ReturnType<typeof setTimeout> | null = null;
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      if (this.minuterie) clearTimeout(this.minuterie);
      this.minuterie = null;
    });
    this.recharger();
    this.referentiels.espacesDeEcole(this.donnees.ecole.id).subscribe({
      next: (espaces) => this.espaces.set(espaces),
    });
  }

  protected libelleEtat(etat: EtatTraitement): string {
    return LIBELLES_ETAT[etat];
  }

  protected libellePublication(statut: StatutPublication): string {
    return LIBELLES_PUBLICATION[statut];
  }

  protected classe(etat: EtatTraitement): string {
    return classeEtat(etat);
  }

  protected taille(octets: number): string {
    return formaterTaille(octets);
  }

  protected enregistrer(): void {
    this.executer(
      this.api.modifier(this.document().id, {
        titre: this.titre().trim(),
        auteur: this.auteur(),
        date_document: this.dateDocument() || undefined,
        description: this.description(),
        tags: this.tags()
          .split(',')
          .map((t) => t.trim())
          .filter((t) => t.length > 0),
      }),
      'Informations enregistrées.',
    );
  }

  protected changerPublication(statut: StatutPublication): void {
    this.executer(this.api.changerPublication(this.document().id, statut), 'Publication mise à jour.');
  }

  protected async deplacer(espaceId: string): Promise<void> {
    if (espaceId === this.document().espace.id) return;
    const cible = this.espaces().find((e) => e.id === espaceId);
    const ok = await this.confirmation.ask({
      title: 'Déplacer le document ?',
      message: `Le document sera visible par les personnes qui ont accès à « ${cible?.nom ?? 'cet espace'} », et non plus par celles de « ${this.document().espace.nom} ».`,
      confirmLabel: 'Déplacer',
    });
    if (!ok) {
      // Remet la liste déroulante sur l'espace actuel
      this.document.update((d) => ({ ...d }));
      return;
    }
    this.executer(this.api.deplacer(this.document().id, espaceId), 'Document déplacé.');
  }

  protected reessayer(): void {
    this.executer(this.api.reessayer(this.document().id), 'Traitement relancé.');
  }

  protected choisirVersion(evenement: Event): void {
    const fichier = (evenement.target as HTMLInputElement).files?.[0] ?? null;
    if (fichier && fichier.size > TAILLE_MAX_OCTETS) {
      this.toast.error(`Fichier trop volumineux (${formaterTaille(TAILLE_MAX_OCTETS)} au maximum).`);
      this.nouveauFichier.set(null);
      return;
    }
    this.nouveauFichier.set(fichier);
  }

  protected envoyerVersion(): void {
    const fichier = this.nouveauFichier();
    if (!fichier || this.occupe()) return;
    this.occupe.set(true);
    this.progression.set(0);
    this.api.ajouterVersion(this.document().id, fichier, this.commentaire()).subscribe({
      next: (evenement) => {
        if (evenement.type === HttpEventType.UploadProgress && evenement.total) {
          this.progression.set(Math.round((100 * evenement.loaded) / evenement.total));
        } else if (evenement.type === HttpEventType.Response && evenement.body) {
          this.appliquer(evenement.body);
          this.planifierSiEnTraitement(evenement.body);
          this.nouveauFichier.set(null);
          this.commentaire.set('');
          this.progression.set(null);
          this.occupe.set(false);
          this.toast.success('Nouvelle version déposée : elle va être indexée.');
        }
      },
      error: () => {
        this.progression.set(null);
        this.occupe.set(false);
      },
    });
  }

  protected telecharger(versionId: string): void {
    this.api.urlVersion(this.document().id, versionId).subscribe({
      next: ({ url }) => window.open(url, '_blank', 'noopener'),
    });
  }

  protected async supprimer(): Promise<void> {
    const ok = await this.confirmation.ask({
      title: 'Supprimer le document ?',
      message: `« ${this.document().titre} » ne sera plus interrogeable. Les réponses qui l’ont déjà cité restent dans l’historique, avec la mention « source non disponible ».`,
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) return;
    this.occupe.set(true);
    this.api.supprimer(this.document().id).subscribe({
      next: () => {
        this.toast.success('Document supprimé.');
        this.dialogRef.close('supprime');
      },
      error: () => this.occupe.set(false),
    });
  }

  protected fermer(): void {
    this.dialogRef.close(this.modifie ? 'modifie' : null);
  }

  /** Recharge le détail (avec toutes les versions) ; se répète tant que le traitement est en cours. */
  private recharger(): void {
    this.api.trouver(this.document().id).subscribe({
      next: (document) => {
        this.appliquer(document, false);
        this.planifierSiEnTraitement(document);
      },
    });
  }

  /** Un seul rafraîchissement programmé à la fois, annulé à la fermeture de la fenêtre. */
  private planifierSiEnTraitement(document: DocumentItem): void {
    if (this.minuterie) clearTimeout(this.minuterie);
    this.minuterie = null;
    if (estEnTraitement(document.version_courante?.etat)) {
      this.minuterie = setTimeout(() => this.recharger(), 5000);
    }
  }

  private appliquer(document: DocumentItem, marquerModifie = true): void {
    this.document.set(document);
    this.titre.set(document.titre);
    this.auteur.set(document.auteur ?? '');
    this.dateDocument.set(document.date_document ?? '');
    this.tags.set(document.tags.join(', '));
    this.description.set(document.description ?? '');
    if (marquerModifie) this.modifie = true;
  }

  private executer(requete: ReturnType<DocumentsApiService['modifier']>, message: string): void {
    this.occupe.set(true);
    requete.subscribe({
      next: (document) => {
        this.appliquer(document);
        this.occupe.set(false);
        this.toast.success(message);
        this.planifierSiEnTraitement(document);
      },
      error: () => {
        this.occupe.set(false);
        this.recharger();
      },
    });
  }
}
