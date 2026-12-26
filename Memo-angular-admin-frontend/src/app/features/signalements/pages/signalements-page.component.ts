import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Dialog } from '@angular/cdk/dialog';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { EcoleOption } from '@core/models/referentiels';
import { PaginationComponent } from '@shared/ui/pagination/pagination.component';
import { DateFormatPipe } from '@shared/pipes/date-format.pipe';
import { SignalementsApiService } from '../services/signalements-api.service';
import {
  LIBELLES_MOTIF,
  LIBELLES_STATUT,
  MotifSignalement,
  SignalementResume,
  SignalementsStatistiques,
  StatutSignalement,
  classeStatut,
  nomPersonne,
} from '../models/signalement';
import {
  ResultatDetailSignalement,
  SignalementDetailModalComponent,
  SignalementDetailModalData,
} from '../components/signalement-detail-modal/signalement-detail-modal.component';

/**
 * Supervision des réponses signalées depuis l'application mobile (cahier EF-ET-08, EF-AE-07).
 * L'Administrateur école voit son école ; l'Administrateur plateforme toutes les écoles.
 */
@Component({
  selector: 'app-signalements-page',
  imports: [FormsModule, PaginationComponent, DateFormatPipe],
  template: `
    <div class="ui-page">
      <header class="ui-page-header">
        <div>
          <span class="ui-tag">Qualité des réponses</span>
          <h1 class="ui-title">Signalements</h1>
          <p class="ui-subtitle">
            Réponses jugées fausses ou inadaptées par les utilisateurs. Chaque signalement montre ce que l’IA a lu :
            corrigez la source (nouvelle version, dépublication), puis clôturez-le.
          </p>
        </div>
      </header>

      <section class="ui-stats" aria-label="Indicateurs">
        <button type="button" class="ui-card ui-stat stat-filtre" [class.actif]="filtreStatut() === 'nouveau'" (click)="filtrerStatut('nouveau')">
          <span class="ui-stat-label">Nouveaux</span>
          <span class="ui-stat-value">{{ stats()?.nouveau ?? '—' }}</span>
        </button>
        <button type="button" class="ui-card ui-stat stat-filtre" [class.actif]="filtreStatut() === 'en_cours'" (click)="filtrerStatut('en_cours')">
          <span class="ui-stat-label">En cours</span>
          <span class="ui-stat-value">{{ stats()?.en_cours ?? '—' }}</span>
        </button>
        <button type="button" class="ui-card ui-stat stat-filtre" [class.actif]="filtreStatut() === 'traite'" (click)="filtrerStatut('traite')">
          <span class="ui-stat-label">Traités</span>
          <span class="ui-stat-value">{{ stats()?.traite ?? '—' }}</span>
        </button>
        <button type="button" class="ui-card ui-stat stat-filtre" [class.actif]="filtreStatut() === 'rejete'" (click)="filtrerStatut('rejete')">
          <span class="ui-stat-label">Rejetés</span>
          <span class="ui-stat-value">{{ stats()?.rejete ?? '—' }}</span>
        </button>
      </section>

      <section class="ui-filters" aria-label="Filtres">
        <div class="ui-field ui-field-grow">
          <label class="ui-label" for="f-recherche">Recherche</label>
          <input
            id="f-recherche"
            class="ui-input"
            placeholder="Texte de la question…"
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
          <label class="ui-label" for="f-statut">Statut</label>
          <select id="f-statut" class="ui-select" [ngModel]="filtreStatut()" (ngModelChange)="filtrerStatut($event)">
            <option value="">Tous</option>
            @for (s of statuts; track s) {
              <option [value]="s">{{ libelleStatut(s) }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="f-motif">Motif</label>
          <select id="f-motif" class="ui-select" [ngModel]="filtreMotif()" (ngModelChange)="filtrerMotif($event)">
            <option value="">Tous</option>
            @for (m of motifs; track m) {
              <option [value]="m">{{ libelleMotif(m) }}</option>
            }
          </select>
        </div>
      </section>

      @if (chargement() && signalements().length === 0) {
        <div class="ui-spinner" aria-label="Chargement"></div>
      } @else if (signalements().length === 0) {
        <div class="ui-card ui-empty">
          <h3>Aucun signalement</h3>
          <p>Les réponses signalées depuis l’application mobile apparaîtront ici.</p>
        </div>
      } @else {
        <div class="ui-table-wrap">
          <table class="ui-table">
            <caption class="visually-hidden">Signalements de réponses</caption>
            <thead>
              <tr>
                <th scope="col">Question</th>
                <th scope="col">Motif</th>
                <th scope="col">Signalé par</th>
                @if (ecoles().length > 1) {
                  <th scope="col">École</th>
                }
                <th scope="col">Statut</th>
                <th scope="col">Date</th>
              </tr>
            </thead>
            <tbody>
              @for (s of signalements(); track s.id) {
                <tr>
                  <td>
                    <button type="button" class="ui-btn-link question" (click)="ouvrir(s)">{{ s.question }}</button>
                    @if (s.commentaire) {
                      <div class="ui-muted commentaire">« {{ s.commentaire }} »</div>
                    }
                  </td>
                  <td>{{ libelleMotif(s.motif) }}</td>
                  <td>
                    {{ nom(s.auteur) }}
                    @if (s.auteur.email && s.auteur.nom_complet) {
                      <div class="ui-muted">{{ s.auteur.email }}</div>
                    }
                  </td>
                  @if (ecoles().length > 1) {
                    <td class="ui-muted">{{ nomEcole(s.ecole_id) }}</td>
                  }
                  <td><span [class]="'ui-badge ' + classe(s.statut)">{{ libelleStatut(s.statut) }}</span></td>
                  <td class="ui-muted">{{ s.cree_a | dateFormat }}</td>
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

    .stat-filtre {
      text-align: left;
      cursor: pointer;
      font: inherit;
      color: inherit;
      border: 1px solid var(--color-border);
    }

    .stat-filtre.actif {
      border-color: var(--color-primary);
      box-shadow: 0 0 0 1px var(--color-primary);
    }

    .question {
      text-align: left;
      max-width: 32rem;
    }

    .commentaire {
      max-width: 32rem;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignalementsPageComponent implements OnInit {
  private readonly api = inject(SignalementsApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly dialog = inject(Dialog);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly limite = 20;
  protected readonly statuts: StatutSignalement[] = ['nouveau', 'en_cours', 'traite', 'rejete'];
  protected readonly motifs = Object.keys(LIBELLES_MOTIF) as MotifSignalement[];

  protected readonly signalements = signal<SignalementResume[]>([]);
  protected readonly stats = signal<SignalementsStatistiques | null>(null);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly chargement = signal(false);
  protected readonly ecoles = signal<EcoleOption[]>([]);
  protected readonly recherche = signal('');
  protected readonly filtreEcole = signal('');
  protected readonly filtreStatut = signal<StatutSignalement | ''>('nouveau');
  protected readonly filtreMotif = signal<MotifSignalement | ''>('');

  private readonly nomsEcoles = computed(() => new Map(this.ecoles().map((e) => [e.id, e.nom])));
  private minuterieRecherche: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      if (this.minuterieRecherche) clearTimeout(this.minuterieRecherche);
    });
    this.referentiels.ecoles().subscribe({ next: (ecoles) => this.ecoles.set(ecoles) });
    this.rafraichir();
  }

  protected rafraichir(): void {
    this.chargement.set(true);
    this.api
      .lister({
        page: this.page(),
        limit: this.limite,
        statut: this.filtreStatut(),
        motif: this.filtreMotif(),
        ecole_id: this.filtreEcole() || undefined,
        recherche: this.recherche(),
      })
      .subscribe({
        next: (res) => {
          this.signalements.set(res.data);
          this.total.set(res.total);
          this.chargement.set(false);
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

  /** Cliquer sur l'indicateur déjà actif retire le filtre. */
  protected filtrerStatut(statut: StatutSignalement | ''): void {
    this.filtreStatut.set(this.filtreStatut() === statut && statut !== '' ? '' : statut);
    this.page.set(1);
    this.rafraichir();
  }

  protected filtrerMotif(motif: MotifSignalement | ''): void {
    this.filtreMotif.set(motif);
    this.page.set(1);
    this.rafraichir();
  }

  protected filtrerEcole(ecoleId: string): void {
    this.filtreEcole.set(ecoleId);
    this.page.set(1);
    this.rafraichir();
  }

  protected changerPage(page: number): void {
    this.page.set(page);
    this.rafraichir();
  }

  protected ouvrir(s: SignalementResume): void {
    const ref = this.dialog.open<ResultatDetailSignalement, SignalementDetailModalData>(SignalementDetailModalComponent, {
      data: { id: s.id, ecoleNom: this.ecoles().length > 1 ? this.nomEcole(s.ecole_id) : null },
    });
    ref.closed.subscribe((modifie) => {
      if (modifie) this.rafraichir();
    });
  }

  protected libelleMotif(motif: MotifSignalement): string {
    return LIBELLES_MOTIF[motif] ?? motif;
  }

  protected libelleStatut(statut: StatutSignalement): string {
    return LIBELLES_STATUT[statut] ?? statut;
  }

  protected classe(statut: StatutSignalement): string {
    return classeStatut(statut);
  }

  protected nom(p: SignalementResume['auteur']): string {
    return nomPersonne(p);
  }

  protected nomEcole(id: string): string {
    return this.nomsEcoles().get(id) ?? '—';
  }
}
