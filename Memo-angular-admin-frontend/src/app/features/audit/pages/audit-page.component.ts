import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { SessionService } from '@core/services/session.service';
import { EcoleOption } from '@core/models/referentiels';
import { PaginationComponent } from '@shared/ui/pagination/pagination.component';
import { DateFormatPipe } from '@shared/pipes/date-format.pipe';
import { ToastService } from '@shared/ui/toast/toast.service';
import { AuditApiService } from '../services/audit-api.service';
import {
  CategorieAudit,
  EntreeAudit,
  LIBELLES_CATEGORIE,
  LIBELLES_RESULTAT,
  ResultatAudit,
  VerificationAudit,
  classeResultat,
  detailsAffichables,
} from '../models/audit';

/**
 * Journal d'audit (cahier EF-AP-04) : qui a fait quoi, quand, sur quoi.
 * Lecture seule : le journal ne peut être ni modifié ni effacé, et l'administrateur de plateforme
 * peut vérifier qu'aucune entrée n'a été altérée.
 */
@Component({
  selector: 'app-audit-page',
  imports: [FormsModule, PaginationComponent, DateFormatPipe],
  template: `
    <div class="ui-page">
      <header class="ui-page-header">
        <div>
          <span class="ui-tag">Traçabilité</span>
          <h1 class="ui-title">Audit</h1>
          <p class="ui-subtitle">
            Toutes les actions d’administration, dans l’ordre où elles ont eu lieu. Ce journal ne peut être ni modifié
            ni effacé.
          </p>
        </div>
        @if (estAdminPlateforme()) {
          <button type="button" class="ui-btn ui-btn-secondary" (click)="verifier()" [disabled]="verification() === 'en_cours'">
            {{ verification() === 'en_cours' ? 'Vérification…' : 'Vérifier l’intégrité' }}
          </button>
        }
      </header>

      @if (resultatVerification(); as v) {
        <p [class]="'ui-alert ' + (v.valide ? 'ui-alert-info' : 'ui-alert-warning')" role="status">
          @if (v.valide) {
            Journal intact : {{ v.nb_entrees }} entrée(s) vérifiée(s) le {{ v.verifie_a | dateFormat }}.
          } @else {
            Attention : la chaîne d’empreintes est rompue à l’entrée n° {{ v.premiere_rupture }}. Le journal a été
            modifié en dehors de l’application.
          }
        </p>
      }

      <section class="ui-filters" aria-label="Filtres">
        <div class="ui-field ui-field-grow">
          <label class="ui-label" for="a-recherche">Recherche</label>
          <input
            id="a-recherche"
            class="ui-input"
            placeholder="Action, titre de document, e-mail…"
            [ngModel]="recherche()"
            (ngModelChange)="surRecherche($event)"
          />
        </div>
        @if (ecoles().length > 1) {
          <div class="ui-field">
            <label class="ui-label" for="a-ecole">École</label>
            <select id="a-ecole" class="ui-select" [ngModel]="filtreEcole()" (ngModelChange)="filtrer(filtreEcole, $event)">
              <option value="">Toutes</option>
              @for (ecole of ecoles(); track ecole.id) {
                <option [value]="ecole.id">{{ ecole.nom }}</option>
              }
            </select>
          </div>
        }
        <div class="ui-field">
          <label class="ui-label" for="a-categorie">Domaine</label>
          <select id="a-categorie" class="ui-select" [ngModel]="filtreCategorie()" (ngModelChange)="filtrer(filtreCategorie, $event)">
            <option value="">Tous</option>
            @for (c of categories; track c) {
              <option [value]="c">{{ libelleCategorie(c) }}</option>
            }
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="a-resultat">Résultat</label>
          <select id="a-resultat" class="ui-select" [ngModel]="filtreResultat()" (ngModelChange)="filtrer(filtreResultat, $event)">
            <option value="">Tous</option>
            <option value="succes">Succès</option>
            <option value="refus">Refusé</option>
            <option value="echec">Échec</option>
          </select>
        </div>
        <div class="ui-field">
          <label class="ui-label" for="a-du">Du</label>
          <input id="a-du" type="date" class="ui-input" [ngModel]="dateMin()" (ngModelChange)="filtrer(dateMin, $event)" />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="a-au">Au</label>
          <input id="a-au" type="date" class="ui-input" [ngModel]="dateMax()" (ngModelChange)="filtrer(dateMax, $event)" />
        </div>
      </section>

      @if (chargement() && entrees().length === 0) {
        <div class="ui-spinner" aria-label="Chargement"></div>
      } @else if (entrees().length === 0) {
        <div class="ui-card ui-empty">
          <h3>Aucune entrée</h3>
          <p>Aucune action ne correspond à ces filtres.</p>
        </div>
      } @else {
        <div class="ui-table-wrap">
          <table class="ui-table">
            <caption class="visually-hidden">Journal d’audit</caption>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Action</th>
                <th scope="col">Auteur</th>
                @if (ecoles().length > 1) {
                  <th scope="col">École</th>
                }
                <th scope="col">Résultat</th>
                <th scope="col"><span class="visually-hidden">Détails</span></th>
              </tr>
            </thead>
            <tbody>
              @for (e of entrees(); track e.id) {
                <tr>
                  <td class="ui-muted date">{{ e.cree_a | dateFormat }}</td>
                  <td>
                    {{ e.libelle }}
                    <div class="ui-muted">{{ libelleCategorie(e.categorie) }}</div>
                  </td>
                  <td>
                    @if (e.auteur; as a) {
                      {{ a.nom_complet || a.email || 'Compte supprimé' }}
                      @if (a.nom_complet && a.email) {
                        <div class="ui-muted">{{ a.email }}</div>
                      }
                    } @else {
                      <span class="ui-muted">Système</span>
                    }
                  </td>
                  @if (ecoles().length > 1) {
                    <td class="ui-muted">{{ e.ecole_id ? nomEcole(e.ecole_id) : 'Plateforme' }}</td>
                  }
                  <td><span [class]="'ui-badge ' + classe(e.resultat)">{{ libelleResultat(e.resultat) }}</span></td>
                  <td>
                    <button
                      type="button"
                      class="ui-btn ui-btn-ghost ui-btn-sm"
                      [attr.aria-expanded]="ouverte() === e.id"
                      (click)="basculer(e.id)"
                    >
                      {{ ouverte() === e.id ? 'Masquer' : 'Détails' }}
                    </button>
                  </td>
                </tr>
                @if (ouverte() === e.id) {
                  <tr class="ligne-details">
                    <td [attr.colspan]="ecoles().length > 1 ? 6 : 5">
                      <dl class="ui-dl">
                        @if (e.cible_type) {
                          <dt>Objet</dt>
                          <dd>{{ e.cible_type }} <span class="ui-muted">{{ e.cible_id }}</span></dd>
                        }
                        @for (d of details(e); track d.cle) {
                          <dt>{{ d.cle }}</dt>
                          <dd class="valeur">{{ d.valeur }}</dd>
                        }
                        <dt>Entrée n°</dt>
                        <dd class="ui-muted">{{ e.id }} — {{ e.action }}</dd>
                      </dl>
                    </td>
                  </tr>
                }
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

    .date {
      white-space: nowrap;
    }

    .ligne-details td {
      background: var(--color-surface-hover);
    }

    .valeur {
      white-space: pre-wrap;
      word-break: break-word;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuditPageComponent implements OnInit {
  private readonly api = inject(AuditApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly session = inject(SessionService);
  private readonly toast = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly limite = 30;
  protected readonly categories = Object.keys(LIBELLES_CATEGORIE) as CategorieAudit[];

  protected readonly entrees = signal<EntreeAudit[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly chargement = signal(false);
  protected readonly ouverte = signal<string | null>(null);
  protected readonly ecoles = signal<EcoleOption[]>([]);
  protected readonly recherche = signal('');
  protected readonly filtreEcole = signal('');
  protected readonly filtreCategorie = signal<CategorieAudit | ''>('');
  protected readonly filtreResultat = signal<ResultatAudit | ''>('');
  protected readonly dateMin = signal('');
  protected readonly dateMax = signal('');
  protected readonly verification = signal<'repos' | 'en_cours'>('repos');
  protected readonly resultatVerification = signal<VerificationAudit | null>(null);

  protected readonly estAdminPlateforme = this.session.estAdminPlateforme;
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
        categorie: this.filtreCategorie(),
        resultat: this.filtreResultat(),
        ecole_id: this.filtreEcole() || undefined,
        recherche: this.recherche(),
        date_min: this.dateMin() || undefined,
        date_max: this.dateMax() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.entrees.set(res.data);
          this.total.set(res.total);
          this.chargement.set(false);
        },
        error: () => this.chargement.set(false),
      });
  }

  protected surRecherche(valeur: string): void {
    this.recherche.set(valeur);
    if (this.minuterieRecherche) clearTimeout(this.minuterieRecherche);
    this.minuterieRecherche = setTimeout(() => {
      this.page.set(1);
      this.rafraichir();
    }, 350);
  }

  /** Change un filtre, revient à la première page et recharge. */
  protected filtrer<T>(filtre: { set: (v: T) => void }, valeur: T): void {
    filtre.set(valeur);
    this.page.set(1);
    this.rafraichir();
  }

  protected changerPage(page: number): void {
    this.page.set(page);
    this.ouverte.set(null);
    this.rafraichir();
  }

  protected basculer(id: string): void {
    this.ouverte.set(this.ouverte() === id ? null : id);
  }

  protected verifier(): void {
    this.verification.set('en_cours');
    this.api.verifier().subscribe({
      next: (v) => {
        this.verification.set('repos');
        this.resultatVerification.set(v);
        if (v.valide) this.toast.success('Le journal d’audit est intact.');
        else this.toast.warning('Le journal d’audit a été altéré.');
      },
      error: () => this.verification.set('repos'),
    });
  }

  protected details(e: EntreeAudit): { cle: string; valeur: string }[] {
    return detailsAffichables(e.details);
  }

  protected libelleCategorie(c: CategorieAudit): string {
    return LIBELLES_CATEGORIE[c] ?? c;
  }

  protected libelleResultat(r: ResultatAudit): string {
    return LIBELLES_RESULTAT[r] ?? r;
  }

  protected classe(r: ResultatAudit): string {
    return classeResultat(r);
  }

  protected nomEcole(id: string): string {
    return this.nomsEcoles().get(id) ?? '—';
  }
}
