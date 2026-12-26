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
import { Subscription } from 'rxjs';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { EcoleOption, EspaceOption } from '@core/models/referentiels';
import { DocumentsApiService } from '../../services/documents-api.service';
import {
  DocumentItem,
  FORMATS_ACCEPTES,
  StatutPublication,
  TAILLE_MAX_OCTETS,
  formaterTaille,
} from '../../models/document';

export interface DocumentDepotModalData {
  ecoles: EcoleOption[];
  ecoleParDefaut?: string | null;
  espaceParDefaut?: string | null;
}

/**
 * Dépôt d'un document : espace cible, fichier (PDF ou image), métadonnées.
 * Après le dépôt, le document est indexé en tâche de fond : son état passe de « En attente »
 * à « Disponible » dans la liste.
 */
@Component({
  selector: 'app-document-depot-modal',
  imports: [FormsModule],
  host: { class: 'ui-modal' },
  template: `
    <div class="ui-modal-header">
      <div>
        <h2 id="titre-depot">Déposer un document</h2>
        <p>PDF, JPEG, PNG ou HEIC, {{ tailleMax }} au maximum. Il sera indexé automatiquement après le dépôt.</p>
      </div>
      <button type="button" class="ui-modal-close" (click)="fermer()" aria-label="Fermer" [disabled]="envoi()">&times;</button>
    </div>

    <form class="ui-modal-body" (ngSubmit)="deposer()" aria-labelledby="titre-depot">
      <div class="ui-grid-2">
        <div class="ui-field">
          <label class="ui-label" for="d-ecole">École <span class="ui-required">*</span></label>
          <select id="d-ecole" name="ecole" class="ui-select" [ngModel]="ecoleId()" (ngModelChange)="changerEcole($event)">
            <option value="" disabled>Choisir une école</option>
            @for (ecole of ecolesActives; track ecole.id) {
              <option [value]="ecole.id">{{ ecole.nom }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="d-espace">Espace <span class="ui-required">*</span></label>
          <select
            id="d-espace"
            name="espace"
            class="ui-select"
            [ngModel]="espaceId()"
            (ngModelChange)="espaceId.set($event)"
            [disabled]="!ecoleId() || chargementEspaces()"
          >
            <option value="" disabled>{{ chargementEspaces() ? 'Chargement…' : 'Choisir un espace' }}</option>
            @for (espace of espacesActifs(); track espace.id) {
              <option [value]="espace.id">{{ espace.nom }}</option>
            }
          </select>
          <p class="ui-help">Le document sera visible par les personnes qui ont accès à cet espace et à ses sous-espaces.</p>
        </div>

        <div class="ui-field ui-span-2">
          <label class="ui-label" for="d-fichier">Fichier <span class="ui-required">*</span></label>
          <input id="d-fichier" type="file" class="ui-input" [accept]="formats" (change)="choisirFichier($event)" />
          @if (fichier(); as f) {
            <p class="ui-help">{{ f.name }} — {{ taille(f.size) }}</p>
          }
        </div>

        <div class="ui-field ui-span-2">
          <label class="ui-label" for="d-titre">Titre</label>
          <input id="d-titre" name="titre" class="ui-input" maxlength="255" [ngModel]="titre()" (ngModelChange)="titre.set($event)" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="d-auteur">Auteur</label>
          <input id="d-auteur" name="auteur" class="ui-input" [ngModel]="auteur()" (ngModelChange)="auteur.set($event)" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="d-date">Date du document</label>
          <input id="d-date" name="date" type="date" class="ui-input" [ngModel]="dateDocument()" (ngModelChange)="dateDocument.set($event)" />
        </div>
        <div class="ui-field ui-span-2">
          <label class="ui-label" for="d-tags">Étiquettes</label>
          <input
            id="d-tags"
            name="tags"
            class="ui-input"
            placeholder="examens, mathématiques, trimestre 2"
            [ngModel]="tags()"
            (ngModelChange)="tags.set($event)"
          />
          <p class="ui-help">Séparées par des virgules. Elles aident à filtrer, sans changer les droits d’accès.</p>
        </div>
        <div class="ui-field ui-span-2">
          <label class="ui-label" for="d-description">Description</label>
          <textarea id="d-description" name="description" class="ui-textarea" rows="2" [ngModel]="description()" (ngModelChange)="description.set($event)"></textarea>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="d-publication">Publication</label>
          <select id="d-publication" name="publication" class="ui-select" [ngModel]="publication()" (ngModelChange)="publication.set($event)">
            <option value="publie">Publié (interrogeable dès l’indexation)</option>
            <option value="brouillon">Brouillon (non interrogeable)</option>
          </select>
        </div>
      </div>

      @if (envoi()) {
        <div class="progression" role="progressbar" [attr.aria-valuenow]="progression()" aria-valuemin="0" aria-valuemax="100">
          <div class="barre" [style.width.%]="progression()"></div>
        </div>
        <p class="ui-help">Envoi en cours… {{ progression() }} %</p>
      }
      @if (erreur(); as message) {
        <p class="ui-alert ui-alert-warning" role="alert">{{ message }}</p>
      }

      <div class="ui-modal-footer pied">
        <button type="button" class="ui-btn ui-btn-secondary" (click)="fermer()" [disabled]="envoi()">Annuler</button>
        <button type="submit" class="ui-btn ui-btn-primary" [disabled]="!!erreurValidation() || envoi()">
          {{ envoi() ? 'Envoi…' : 'Déposer' }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .progression {
      height: 8px;
      border-radius: 9999px;
      background: var(--color-surface-hover);
      overflow: hidden;
    }

    .barre {
      height: 100%;
      background: linear-gradient(90deg, #2563eb, #3b82f6);
      transition: width 0.2s ease;
    }

    .pied {
      padding: 1rem 0 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentDepotModalComponent implements OnInit {
  protected readonly data = inject<DocumentDepotModalData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<DocumentItem | null>>(DialogRef);
  private readonly api = inject(DocumentsApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly formats = FORMATS_ACCEPTES;
  protected readonly tailleMax = formaterTaille(TAILLE_MAX_OCTETS);
  protected readonly ecolesActives = this.data.ecoles.filter((e) => e.statut === 'active');

  protected readonly ecoleId = signal(
    this.data.ecoleParDefaut ?? (this.ecolesActives.length === 1 ? this.ecolesActives[0].id : ''),
  );
  protected readonly espaceId = signal(this.data.espaceParDefaut ?? '');
  protected readonly espaces = signal<EspaceOption[]>([]);
  protected readonly chargementEspaces = signal(false);
  protected readonly fichier = signal<File | null>(null);
  protected readonly titre = signal('');
  protected readonly auteur = signal('');
  protected readonly dateDocument = signal('');
  protected readonly tags = signal('');
  protected readonly description = signal('');
  protected readonly publication = signal<StatutPublication>('publie');
  protected readonly envoi = signal(false);
  protected readonly progression = signal(0);
  protected readonly erreur = signal<string | null>(null);

  protected readonly espacesActifs = computed(() => this.espaces().filter((e) => e.statut === 'actif'));
  protected readonly erreurValidation = computed<string | null>(() => {
    if (!this.espaceId()) return 'Choisissez l’espace.';
    const f = this.fichier();
    if (!f) return 'Choisissez un fichier.';
    if (f.size > TAILLE_MAX_OCTETS) return `Fichier trop volumineux (${this.tailleMax} au maximum).`;
    return null;
  });

  private envoiEnCours: Subscription | null = null;

  ngOnInit(): void {
    if (this.ecoleId()) this.chargerEspaces(this.ecoleId());
    this.destroyRef.onDestroy(() => this.envoiEnCours?.unsubscribe());
  }

  protected changerEcole(ecoleId: string): void {
    this.ecoleId.set(ecoleId);
    this.espaceId.set('');
    this.chargerEspaces(ecoleId);
  }

  protected choisirFichier(evenement: Event): void {
    const fichier = (evenement.target as HTMLInputElement).files?.[0] ?? null;
    this.fichier.set(fichier);
    this.erreur.set(null);
    if (fichier && !this.titre().trim()) {
      this.titre.set(fichier.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim());
    }
  }

  protected taille(octets: number): string {
    return formaterTaille(octets);
  }

  protected deposer(): void {
    const fichier = this.fichier();
    if (this.erreurValidation() || this.envoi() || !fichier) return;
    this.envoi.set(true);
    this.progression.set(0);
    this.erreur.set(null);

    this.envoiEnCours = this.api
      .deposer(fichier, {
        espace_id: this.espaceId(),
        titre: this.titre(),
        auteur: this.auteur(),
        date_document: this.dateDocument() || undefined,
        description: this.description(),
        tags: this.tags()
          .split(',')
          .map((t) => t.trim())
          .filter((t) => t.length > 0),
        statut_publication: this.publication(),
      })
      .subscribe({
        next: (evenement) => {
          if (evenement.type === HttpEventType.UploadProgress && evenement.total) {
            this.progression.set(Math.round((100 * evenement.loaded) / evenement.total));
          } else if (evenement.type === HttpEventType.Response) {
            this.dialogRef.close(evenement.body);
          }
        },
        // Le message est affiché par l'intercepteur ; la fenêtre reste ouverte
        error: () => this.envoi.set(false),
      });
  }

  protected fermer(): void {
    if (!this.envoi()) this.dialogRef.close(null);
  }

  private chargerEspaces(ecoleId: string): void {
    this.chargementEspaces.set(true);
    this.referentiels.espacesDeEcole(ecoleId).subscribe({
      next: (espaces) => {
        this.espaces.set(espaces);
        this.chargementEspaces.set(false);
      },
      error: () => this.chargementEspaces.set(false),
    });
  }
}
