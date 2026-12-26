import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Dialog } from '@angular/cdk/dialog';
import { forkJoin } from 'rxjs';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { SessionService } from '@core/services/session.service';
import { EcoleOption, PermissionCatalogue } from '@core/models/referentiels';
import { ConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { ToastService } from '@shared/ui/toast/toast.service';
import { DateFormatPipe } from '@shared/pipes/date-format.pipe';
import { messageApi } from '@shared/utils/error-message.util';
import { AffectationsApiService } from '../services/affectations-api.service';
import {
  AffectationLigne,
  Attribution,
  EspaceAccessible,
  PersonneResume,
  StatutAffectation,
} from '../models/affectation';
import {
  AttributionFormModalComponent,
  AttributionFormModalData,
} from '../components/attribution-form-modal/attribution-form-modal.component';

interface GroupeEspace {
  espace: string;
  permissions: AffectationLigne[];
}

/**
 * Affectations d'une personne : les rôles qui lui sont attribués, les droits réels qui en
 * découlent (espace × permission) et les espaces qu'elle peut interroger, directs ou hérités.
 */
@Component({
  selector: 'app-affectations-page',
  imports: [FormsModule, DateFormatPipe],
  template: `
    <div class="ui-page">
      <header class="ui-page-header">
        <div>
          <span class="ui-tag">Gestion des accès</span>
          <h1 class="ui-title">Affectations</h1>
          <p class="ui-subtitle">
            Une affectation relie une personne à un espace avec des permissions. C’est elle, et non le rôle, qui
            donne l’accès aux documents.
          </p>
        </div>
      </header>

      <div class="disposition">
        <aside class="ui-card choix" aria-label="Choix de la personne">
          <div class="ui-field">
            <label class="ui-label" for="p-recherche">Rechercher dans vos écoles</label>
            <input
              id="p-recherche"
              class="ui-input"
              placeholder="Nom ou email…"
              [ngModel]="recherche()"
              (ngModelChange)="surRecherche($event)"
            />
          </div>

          <ul class="personnes" role="listbox" aria-label="Personnes">
            @for (p of personnes(); track p.id) {
              <li>
                <button
                  type="button"
                  class="personne"
                  role="option"
                  [attr.aria-selected]="p.id === personne()?.id"
                  [class.active]="p.id === personne()?.id"
                  (click)="choisir(p)"
                >
                  <strong>{{ p.prenom ? p.prenom + ' ' : '' }}{{ p.nom }}</strong>
                  <span class="ui-muted">{{ p.email }}</span>
                </button>
              </li>
            } @empty {
              <li class="ui-muted vide">Aucune personne trouvée.</li>
            }
          </ul>

          <form class="autre-ecole" (ngSubmit)="rechercherEmail()">
            <label class="ui-label" for="p-email">Personne d’une autre école</label>
            <p class="ui-help">Saisissez son adresse email complète pour lui attribuer un rôle dans votre école.</p>
            <div class="ligne">
              <input
                id="p-email"
                name="email"
                type="email"
                class="ui-input"
                placeholder="adresse@exemple.cm"
                [ngModel]="emailExact()"
                (ngModelChange)="emailExact.set($event)"
              />
              <button type="submit" class="ui-btn ui-btn-secondary" [disabled]="!emailExact().includes('@')">
                Chercher
              </button>
            </div>
            @if (erreurEmail(); as erreur) {
              <p class="ui-error">{{ erreur }}</p>
            }
          </form>
        </aside>

        <section class="detail" aria-live="polite">
          @if (!personne()) {
            <div class="ui-card ui-empty">
              <h3>Choisissez une personne</h3>
              <p>Ses rôles, ses droits et les espaces qu’elle peut interroger s’afficheront ici.</p>
            </div>
          } @else {
            <div class="ui-card entete">
              <div>
                <h2 class="nom">{{ personne()!.prenom ? personne()!.prenom + ' ' : '' }}{{ personne()!.nom }}</h2>
                <p class="ui-muted">
                  {{ personne()!.email }}
                  @if (personne()!.ecole) {
                    — rattaché(e) à {{ personne()!.ecole!.nom }}
                  }
                </p>
              </div>
              <div class="ui-actions">
                <label class="ui-checkbox">
                  <input type="checkbox" [checked]="inclureRevoquees()" (change)="basculerRevoquees()" />
                  <span>Afficher l’historique</span>
                </label>
                <button type="button" class="ui-btn ui-btn-primary" (click)="ouvrirAttribution()">
                  + Attribuer un rôle
                </button>
              </div>
            </div>

            @if (chargement()) {
              <div class="ui-spinner" aria-label="Chargement"></div>
            } @else {
              <h3 class="ui-section-title">Rôles attribués</h3>
              @for (a of attributions(); track a.id) {
                <article class="ui-card attribution" [class.inactive]="a.statut !== 'active'">
                  <header class="attribution-entete">
                    <div>
                      <strong>{{ a.role_nom }}</strong>
                      <span [class]="'ui-badge ' + classeStatut(a.statut)">{{ libelleStatut(a.statut) }}</span>
                      <div class="ui-muted">
                        {{ a.ecole_nom ?? (a.ecole_id ? 'École' : 'Toute la plateforme') }}
                        @if (a.espace_variable) {
                          — espace : {{ a.espace_variable.nom }}
                        }
                        — depuis le {{ a.cree_a | dateFormat }}
                      </div>
                      @if (a.permissions_exclues.length > 0) {
                        <div class="exclues">
                          <span class="ui-muted">Retirées à la main :</span>
                          @for (code of a.permissions_exclues; track code) {
                            <span class="ui-chip ui-chip-barre">{{ libellePermission(code) }}</span>
                          }
                        </div>
                      }
                    </div>
                    @if (a.statut === 'active' || a.statut === 'suspendue') {
                      <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm danger" (click)="revoquer(a)">
                        Retirer le rôle
                      </button>
                    }
                  </header>

                  @if (a.affectations.length > 0) {
                    <table class="ui-table droits">
                      <caption class="visually-hidden">Droits produits par le rôle {{ a.role_nom }}</caption>
                      <thead>
                        <tr>
                          <th scope="col">Espace</th>
                          <th scope="col">Permissions</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (groupe of grouper(a.affectations); track groupe.espace) {
                          <tr>
                            <td>{{ groupe.espace }}</td>
                            <td>
                              @for (ligne of groupe.permissions; track ligne.id) {
                                <span class="ui-chip">{{ libellePermission(ligne.permission_code) }}</span>
                              }
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  }
                </article>
              } @empty {
                <div class="ui-card ui-empty">
                  <h3>Aucun rôle dans vos écoles</h3>
                  <p>Cette personne n’a accès à aucun document que vous administrez.</p>
                </div>
              }

              @if (personne()!.ecole) {
                <h3 class="ui-section-title">Espaces interrogeables</h3>
                <p class="ui-help">
                  Calculés avant chaque question au chat : espaces affectés avec « Interroger », leurs espaces parents,
                  et toute l’école pour un Administrateur école.
                </p>
                @if (espaces().length === 0) {
                  <p class="ui-muted">Aucun espace interrogeable.</p>
                } @else {
                  <div class="ui-table-wrap">
                    <table class="ui-table">
                      <thead>
                        <tr>
                          <th scope="col">Espace</th>
                          <th scope="col">École</th>
                          <th scope="col">Accès</th>
                        </tr>
                      </thead>
                      <tbody>
                        @for (e of espaces(); track e.id) {
                          <tr>
                            <td>{{ e.nom }}</td>
                            <td>{{ e.ecole_nom }}</td>
                            <td>
                              @if (e.origine === 'directe') {
                                <span class="ui-badge ui-badge-success">Direct</span>
                              } @else {
                                <span class="ui-badge ui-badge-neutral">Hérité</span>
                              }
                            </td>
                          </tr>
                        }
                      </tbody>
                    </table>
                  </div>
                }
              }
            }
          }
        </section>
      </div>
    </div>
  `,
  styles: `
    .disposition {
      display: grid;
      grid-template-columns: 320px minmax(0, 1fr);
      gap: 1.25rem;
      align-items: start;

      @media (max-width: 900px) {
        grid-template-columns: 1fr;
      }
    }

    .choix {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }

    .personnes {
      list-style: none;
      margin: 0;
      padding: 0;
      max-height: 360px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }

    .personne {
      width: 100%;
      text-align: left;
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
      padding: 0.55rem 0.7rem;
      border: 1px solid transparent;
      border-radius: var(--radius-md);
      background: none;
      font: inherit;
      font-size: 0.875rem;
      cursor: pointer;

      &:hover {
        background: var(--color-surface-hover);
      }

      &.active {
        background: var(--color-primary-light);
        border-color: #93c5fd;
      }
    }

    .vide {
      padding: 0.5rem;
    }

    .autre-ecole {
      border-top: 1px dashed var(--color-border);
      padding-top: 1rem;
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .ligne {
      display: flex;
      gap: 0.5rem;
    }

    .detail {
      display: flex;
      flex-direction: column;
      gap: 0.85rem;
    }

    .entete {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      align-items: center;

      p {
        margin: 0.2rem 0 0;
      }
    }

    .nom {
      margin: 0;
      font-size: 1.15rem;
    }

    .attribution.inactive {
      opacity: 0.7;
    }

    .attribution-entete {
      display: flex;
      justify-content: space-between;
      gap: 1rem;

      strong {
        margin-right: 0.5rem;
      }
    }

    .exclues {
      margin-top: 0.35rem;
    }

    .droits {
      margin-top: 0.75rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
    }

    .danger {
      color: var(--color-danger);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AffectationsPageComponent implements OnInit {
  private readonly api = inject(AffectationsApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly session = inject(SessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly dialog = inject(Dialog);
  private readonly confirmation = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly recherche = signal('');
  protected readonly personnes = signal<PersonneResume[]>([]);
  protected readonly personne = signal<PersonneResume | null>(null);
  protected readonly attributions = signal<Attribution[]>([]);
  protected readonly espaces = signal<EspaceAccessible[]>([]);
  protected readonly chargement = signal(false);
  protected readonly inclureRevoquees = signal(false);
  protected readonly emailExact = signal('');
  protected readonly erreurEmail = signal<string | null>(null);
  private readonly toutesEcoles = signal<EcoleOption[]>([]);
  private readonly permissions = signal<PermissionCatalogue[]>([]);

  private readonly ecolesGerees = computed(() =>
    this.toutesEcoles().filter((e) => e.statut === 'active' && this.session.peutDansEcole('gerer_utilisateurs', e.id)),
  );

  private minuterie: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    forkJoin({ ecoles: this.referentiels.ecoles(), permissions: this.referentiels.permissions() }).subscribe({
      next: ({ ecoles, permissions }) => {
        this.toutesEcoles.set(ecoles);
        this.permissions.set(permissions);
      },
    });
    this.chercherPersonnes();

    const idDemande = this.route.snapshot.queryParamMap.get('utilisateur');
    if (idDemande) {
      this.api.personne(idDemande).subscribe({ next: (p) => this.choisir(p) });
    }
  }

  protected surRecherche(valeur: string): void {
    this.recherche.set(valeur);
    if (this.minuterie) clearTimeout(this.minuterie);
    this.minuterie = setTimeout(() => this.chercherPersonnes(), 300);
  }

  protected rechercherEmail(): void {
    this.erreurEmail.set(null);
    this.api.rechercherParEmail(this.emailExact()).subscribe({
      next: (p) => {
        this.emailExact.set('');
        this.choisir(p);
      },
      error: (err) => this.erreurEmail.set(messageApi(err)),
    });
  }

  protected choisir(personne: PersonneResume): void {
    this.personne.set(personne);
    this.charger();
  }

  protected basculerRevoquees(): void {
    this.inclureRevoquees.update((v) => !v);
    this.charger();
  }

  protected ouvrirAttribution(): void {
    const personne = this.personne();
    if (!personne) return;
    const ref = this.dialog.open<Attribution | null, AttributionFormModalData>(AttributionFormModalComponent, {
      data: { personne, ecoles: this.ecolesGerees(), permissions: this.permissions() },
    });
    ref.closed.subscribe((attribution) => {
      if (attribution) {
        this.toast.success(`Rôle « ${attribution.role_nom} » attribué.`);
        this.charger();
      }
    });
  }

  protected async revoquer(a: Attribution): Promise<void> {
    const ok = await this.confirmation.ask({
      title: 'Retirer ce rôle ?',
      message: `Toutes les affectations produites par « ${a.role_nom} » seront révoquées. Elles ne reviendront pas automatiquement.`,
      confirmLabel: 'Retirer',
      danger: true,
    });
    if (!ok) return;
    this.api.revoquer(a.id).subscribe({
      next: () => {
        this.toast.success('Rôle retiré.');
        this.charger();
      },
    });
  }

  protected grouper(lignes: AffectationLigne[]): GroupeEspace[] {
    const groupes = new Map<string, AffectationLigne[]>();
    for (const ligne of lignes) {
      const cle = ligne.espace_nom ?? (ligne.espace_id ? 'Espace supprimé' : 'Toute la plateforme');
      groupes.set(cle, [...(groupes.get(cle) ?? []), ligne]);
    }
    return [...groupes.entries()].map(([espace, permissions]) => ({ espace, permissions }));
  }

  protected libellePermission(code: string): string {
    return this.permissions().find((p) => p.code === code)?.libelle ?? code;
  }

  protected libelleStatut(statut: StatutAffectation): string {
    return { active: 'Active', suspendue: 'Suspendue', revoquee: 'Révoquée', invalidee: 'Invalidée' }[statut];
  }

  protected classeStatut(statut: StatutAffectation): string {
    return {
      active: 'ui-badge-success',
      suspendue: 'ui-badge-warning',
      revoquee: 'ui-badge-neutral',
      invalidee: 'ui-badge-danger',
    }[statut];
  }

  private chercherPersonnes(): void {
    this.api.rechercherPersonnes(this.recherche()).subscribe({
      next: (res) => this.personnes.set(res.data),
    });
  }

  private charger(): void {
    const personne = this.personne();
    if (!personne) return;
    this.chargement.set(true);
    this.api.attributions(personne.id, this.inclureRevoquees()).subscribe({
      next: (attributions) => {
        this.attributions.set(attributions);
        this.chargement.set(false);
      },
      error: () => this.chargement.set(false),
    });
    // Les espaces accessibles ne sont visibles que pour une personne rattachée à une école gérée
    if (personne.ecole) {
      this.api.espacesAccessibles(personne.id).subscribe({
        next: (espaces) => this.espaces.set(espaces),
        error: () => this.espaces.set([]),
      });
    } else {
      this.espaces.set([]);
    }
  }
}
