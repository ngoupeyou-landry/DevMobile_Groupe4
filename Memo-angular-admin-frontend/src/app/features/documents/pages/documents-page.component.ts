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
import { Dialog } from '@angular/cdk/dialog';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { SessionService } from '@core/services/session.service';
import { EcoleOption, EspaceOption } from '@core/models/referentiels';
import { ToastService } from '@shared/ui/toast/toast.service';
import { PaginationComponent } from '@shared/ui/pagination/pagination.component';
import { DateFormatPipe } from '@shared/pipes/date-format.pipe';
import { DocumentsApiService } from '../services/documents-api.service';
import {
  DocumentItem,
  DocumentsFiltres,
  DocumentsStatistiques,
  EtatTraitement,
  LIBELLES_ETAT,
  LIBELLES_PUBLICATION,
  StatutPublication,
  classeEtat,
  estEnTraitement,
  formaterTaille,
} from '../models/document';
import {
  DocumentDepotModalComponent,
  DocumentDepotModalData,
} from '../components/document-depot-modal/document-depot-modal.component';
import {
  DocumentDetailModalComponent,
  ResultatDetailDocument,
} from '../components/document-detail-modal/document-detail-modal.component';

/** Intervalle de rafraîchissement tant qu'un document est en cours de traitement. */
const RAFRAICHISSEMENT_MS = 5000;

/**
 * Corpus documentaire : dépôt, suivi du traitement (en attente → OCR → segmentation →
 * indexation → disponible), métadonnées, versions, publication.
 */
@Component({
  selector: 'app-documents-page',
  imports: [FormsModule, PaginationComponent, DateFormatPipe],
  template: `
    <div class="ui-page">
      <header class="ui-page-header">
        <div>
          <span class="ui-tag">Corpus documentaire</span>
          <h1 class="ui-title">Documents</h1>
          <p class="ui-subtitle">
            Un document déposé est indexé automatiquement, puis devient interrogeable par les personnes qui ont accès à
            son espace.
          </p>
        </div>
        @if (peutDeposer()) {
          <button type="button" class="ui-btn ui-btn-primary" (click)="ouvrirDepot()">+ Déposer un document</button>
        }
      </header>

      <section class="ui-stats" aria-label="Indicateurs">
        <div class="ui-card ui-stat">
          <span class="ui-stat-label">Documents</span>
          <span class="ui-stat-value">{{ stats()?.total ?? '—' }}</span>
          <span class="ui-muted">{{ stats() ? taille(stats()!.taille_totale_octets) : '' }}</span>
        </div>
        <div class="ui-card ui-stat">
          <span class="ui-stat-label">Disponibles</span>
          <span class="ui-stat-value">{{ stats()?.disponibles ?? '—' }}</span>
        </div>
        <div class="ui-card ui-stat">
          <span class="ui-stat-label">En traitement</span>
          <span class="ui-stat-value">{{ stats()?.en_traitement ?? '—' }}</span>
        </div>
        <div class="ui-card ui-stat">
          <span class="ui-stat-label">En erreur</span>
          <span class="ui-stat-value">{{ stats()?.en_erreur ?? '—' }}</span>
        </div>
      </section>

      <section class="ui-filters" aria-label="Filtres">
        <div class="ui-field ui-field-grow">
          <label class="ui-label" for="f-recherche">Recherche</label>
          <input
            id="f-recherche"
            class="ui-input"
            placeholder="Titre, auteur, étiquette…"
            [ngModel]="recherche()"
            (ngModelChange)="surRecherche($event)"
          />
        </div>
        @if (ecoles().length > 1) {
          <div class="ui-field">
            <label class="ui-label" for="f-ecole">École</label>
            <select id="f-ecole" class="ui-select" [ngModel]="filtreEcole()" (ngModelChange)="filtrerEcole($event)">
              <option value="">Toutes</option>
              @for (ecole of ecoles(); track ecole.id) {
                <option [value]="ecole.id">{{ ecole.nom }}</option>
              }
            </select>
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="f-espace">Espace</label>
          <select
            id="f-espace"
            class="ui-select"
            [ngModel]="filtreEspace()"
            (ngModelChange)="filtrerEspace($event)"
            [disabled]="!ecoleCourante()"
          >
            <option value="">{{ ecoleCourante() ? 'Tous' : 'Choisir une école' }}</option>
            @for (espace of espaces(); track espace.id) {
              <option [value]="espace.id">{{ espace.nom }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="f-etat">État</label>
          <select id="f-etat" class="ui-select" [ngModel]="filtreEtat()" (ngModelChange)="filtrerEtat($event)">
            <option value="">Tous</option>
            <option value="disponible">Disponible</option>
            <option value="en_traitement">En traitement</option>
            <option value="en_attente">En attente</option>
            <option value="erreur">En erreur</option>
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="f-publication">Publication</label>
          <select id="f-publication" class="ui-select" [ngModel]="filtrePublication()" (ngModelChange)="filtrerPublication($event)">
            <option value="">Toutes</option>
            <option value="publie">Publié</option>
            <option value="brouillon">Brouillon</option>
            <option value="archive">Archivé</option>
          </select>
        </div>
      </section>

      @if (chargement() && documents().length === 0) {
        <div class="ui-spinner" aria-label="Chargement"></div>
      } @else if (documents().length === 0) {
        <div class="ui-card ui-empty">
          <h3>Aucun document</h3>
          <p>Déposez un PDF ou une image pour alimenter le corpus.</p>
        </div>
      } @else {
        <div class="ui-table-wrap">
          <table class="ui-table">
            <caption class="visually-hidden">Documents du corpus</caption>
            <thead>
              <tr>
                <th scope="col">Document</th>
                <th scope="col">Espace</th>
                <th scope="col">Traitement</th>
                <th scope="col">Publication</th>
                <th scope="col">Version</th>
                <th scope="col">Modifié le</th>
              </tr>
            </thead>
            <tbody>
              @for (d of documents(); track d.id) {
                <tr>
                  <td>
                    <button type="button" class="ui-btn-link" (click)="ouvrirDetail(d)">{{ d.titre }}</button>
                    <div class="ui-muted">
                      {{ d.version_courante?.nom_fichier }}
                      {{ d.version_courante ? '— ' + taille(d.version_courante.taille_octets) : '' }}
                    </div>
                    @for (tag of d.tags; track tag) {
                      <span class="ui-chip">{{ tag }}</span>
                    }
                  </td>
                  <td>
                    {{ d.espace.nom }}
                    <div class="ui-muted">{{ d.ecole.nom }}</div>
                  </td>
                  <td>
                    @if (d.version_courante; as v) {
                      <span [class]="'ui-badge ' + classe(v.etat)">
                        @if (enCours(v.etat)) {
                          <span class="point" aria-hidden="true"></span>
                        }
                        {{ libelleEtat(v.etat) }}
                      </span>
                    }
                  </td>
                  <td>
                    <span [class]="'ui-badge ' + (d.statut_publication === 'publie' ? 'ui-badge-success' : 'ui-badge-neutral')">
                      {{ libellePublication(d.statut_publication) }}
                    </span>
                  </td>
                  <td class="ui-muted">
                    v{{ d.version_courante?.numero ?? 1 }}
                    @if (d.version_active_numero && d.version_active_numero !== d.version_courante?.numero) {
                      <div>(v{{ d.version_active_numero }} interrogeable)</div>
                    }
                  </td>
                  <td class="ui-muted">{{ d.mis_a_jour_a | dateFormat }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        <div class="pagination">
          <app-pagination [page]="page()" [pageSize]="limite" [total]="total()" (pageChange)="changerPage($event)" />
        </div>
      }
    </div>
  `,
  styles: `
    .pagination {
      margin-top: 1rem;
    }

    .point {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: currentColor;
      animation: clignote 1.2s ease-in-out infinite;
    }

    @keyframes clignote {
      50% {
        opacity: 0.3;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .point {
        animation: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DocumentsPageComponent implements OnInit {
  private readonly api = inject(DocumentsApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly session = inject(SessionService);
  private readonly dialog = inject(Dialog);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly limite = 20;
  protected readonly documents = signal<DocumentItem[]>([]);
  protected readonly stats = signal<DocumentsStatistiques | null>(null);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly chargement = signal(false);
  protected readonly ecoles = signal<EcoleOption[]>([]);
  protected readonly espaces = signal<EspaceOption[]>([]);
  protected readonly recherche = signal('');
  protected readonly filtreEcole = signal('');
  protected readonly filtreEspace = signal('');
  protected readonly filtreEtat = signal<DocumentsFiltres['etat']>('');
  protected readonly filtrePublication = signal<StatutPublication | ''>('');

  protected readonly peutDeposer = computed(() => this.session.aPermission('alimenter'));
  /** École utilisée pour le filtre des espaces (la seule, s'il n'y en a qu'une). */
  protected readonly ecoleCourante = computed(
    () => this.filtreEcole() || (this.ecoles().length === 1 ? this.ecoles()[0].id : ''),
  );

  private minuterieRecherche: ReturnType<typeof setTimeout> | null = null;
  private minuterieRafraichissement: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      if (this.minuterieRafraichissement) clearTimeout(this.minuterieRafraichissement);
      if (this.minuterieRecherche) clearTimeout(this.minuterieRecherche);
    });
    this.referentiels.ecoles().subscribe({
      next: (ecoles) => {
        this.ecoles.set(ecoles);
        if (ecoles.length === 1) this.chargerEspaces(ecoles[0].id);
      },
    });
    this.rafraichir();
  }

  protected rafraichir(silencieux = false): void {
    if (!silencieux) this.chargement.set(true);
    this.api
      .lister({
        page: this.page(),
        limit: this.limite,
        recherche: this.recherche(),
        ecole_id: this.filtreEcole() || undefined,
        espace_id: this.filtreEspace() || undefined,
        etat: this.filtreEtat(),
        statut_publication: this.filtrePublication(),
      })
      .subscribe({
        next: (res) => {
          this.documents.set(res.data);
          this.total.set(res.total);
          this.chargement.set(false);
          this.planifierRafraichissement();
        },
        error: () => this.chargement.set(false),
      });
    this.api.statistiques().subscribe({ next: (s) => this.stats.set(s) });
  }

  protected surRecherche(valeur: string): void {
    this.recherche.set(valeur);
    if (this.minuterieRecherche) clearTimeout(this.minuterieRecherche);
    this.minuterieRecherche = setTimeout(() => {
      this.page.set(1);
      this.rafraichir();
    }, 350);
  }

  protected filtrerEcole(ecoleId: string): void {
    this.filtreEcole.set(ecoleId);
    this.filtreEspace.set('');
    this.espaces.set([]);
    if (ecoleId) this.chargerEspaces(ecoleId);
    this.page.set(1);
    this.rafraichir();
  }

  protected filtrerEspace(espaceId: string): void {
    this.filtreEspace.set(espaceId);
    this.page.set(1);
    this.rafraichir();
  }

  protected filtrerEtat(etat: DocumentsFiltres['etat']): void {
    this.filtreEtat.set(etat);
    this.page.set(1);
    this.rafraichir();
  }

  protected filtrerPublication(statut: StatutPublication | ''): void {
    this.filtrePublication.set(statut);
    this.page.set(1);
    this.rafraichir();
  }

  protected changerPage(page: number): void {
    this.page.set(page);
    this.rafraichir();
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

  protected enCours(etat: EtatTraitement): boolean {
    return estEnTraitement(etat);
  }

  protected taille(octets: number): string {
    return formaterTaille(octets);
  }

  protected ouvrirDepot(): void {
    const ref = this.dialog.open<DocumentItem | null, DocumentDepotModalData>(DocumentDepotModalComponent, {
      data: {
        ecoles: this.ecoles(),
        ecoleParDefaut: this.ecoleCourante() || null,
        espaceParDefaut: this.filtreEspace() || null,
      },
    });
    ref.closed.subscribe((document) => {
      if (document) {
        this.toast.success(`« ${document.titre} » a été déposé : il va être indexé.`);
        this.rafraichir();
      }
    });
  }

  protected ouvrirDetail(document: DocumentItem): void {
    const ref = this.dialog.open<ResultatDetailDocument, DocumentItem>(DocumentDetailModalComponent, {
      data: document,
    });
    ref.closed.subscribe((resultat) => {
      if (resultat) this.rafraichir(true);
    });
  }

  /** Tant qu'un document de la page est en traitement, la liste se met à jour toute seule. */
  private planifierRafraichissement(): void {
    if (this.minuterieRafraichissement) clearTimeout(this.minuterieRafraichissement);
    this.minuterieRafraichissement = null;
    if (this.documents().some((d) => estEnTraitement(d.version_courante?.etat))) {
      this.minuterieRafraichissement = setTimeout(() => this.rafraichir(true), RAFRAICHISSEMENT_MS);
    }
  }

  private chargerEspaces(ecoleId: string): void {
    this.referentiels.espacesDeEcole(ecoleId).subscribe({
      next: (espaces) => this.espaces.set(espaces),
    });
  }
}
