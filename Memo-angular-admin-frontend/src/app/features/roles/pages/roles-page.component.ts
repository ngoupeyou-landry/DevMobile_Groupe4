import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Dialog } from '@angular/cdk/dialog';
import { forkJoin } from 'rxjs';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { SessionService } from '@core/services/session.service';
import { EcoleOption, libelleEntree } from '@core/models/referentiels';
import { ConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { ToastService } from '@shared/ui/toast/toast.service';
import { PaginationComponent } from '@shared/ui/pagination/pagination.component';
import { RolesApiService } from '../services/roles-api.service';
import { EntreeRole, PermissionCatalogue, Role, StatutRole } from '../models/role';
import {
  RoleFormModalComponent,
  RoleFormModalData,
} from '../components/role-form-modal/role-form-modal.component';

/**
 * Gestion des rôles (gabarits) : liste filtrée, création, modification, archivage, suppression.
 * Les rôles système sont affichés en lecture seule.
 */
@Component({
  selector: 'app-roles-page',
  imports: [FormsModule, PaginationComponent],
  template: `
    <div class="ui-page">
      <header class="ui-page-header">
        <div>
          <span class="ui-tag">Rôles et permissions</span>
          <h1 class="ui-title">Rôles</h1>
          <p class="ui-subtitle">
            Le rôle prépare, l’affectation accorde, l’espace délimite. Modifier un rôle recalcule les droits des
            personnes qui l’ont reçu.
          </p>
        </div>
        @if (ecolesGerees().length > 0) {
          <button type="button" class="ui-btn ui-btn-primary" (click)="ouvrirCreation()">+ Nouveau rôle</button>
        }
      </header>

      <section class="ui-filters" aria-label="Filtres">
        <div class="ui-field ui-field-grow">
          <label class="ui-label" for="f-recherche">Recherche</label>
          <input
            id="f-recherche"
            class="ui-input"
            placeholder="Nom ou description…"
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
            <option value="actif">Actifs</option>
            <option value="archive">Archivés</option>
          </select>
        </div>
      </section>

      @if (chargement()) {
        <div class="ui-spinner" aria-label="Chargement"></div>
      } @else if (roles().length === 0) {
        <div class="ui-card ui-empty">
          <h3>Aucun rôle</h3>
          <p>Créez un rôle pour définir les espaces et les permissions à attribuer aux personnes.</p>
        </div>
      } @else {
        <div class="liste">
          @for (role of roles(); track role.id) {
            <article class="ui-card role" [class.archive]="role.statut === 'archive'">
              <header class="role-entete">
                <div>
                  <h2 class="role-nom">{{ role.nom }}</h2>
                  <div class="role-badges">
                    <span class="ui-badge ui-badge-neutral">{{ nomEcole(role.ecole_id) }}</span>
                    @if (role.systeme) {
                      <span class="ui-badge ui-badge-info">Système</span>
                    }
                    @if (role.statut === 'archive') {
                      <span class="ui-badge ui-badge-warning">Archivé</span>
                    }
                    <span class="ui-badge ui-badge-neutral">
                      {{ role.nb_attributions }} attribution{{ role.nb_attributions > 1 ? 's' : '' }}
                    </span>
                  </div>
                </div>
                @if (peutModifier(role)) {
                  <div class="ui-actions">
                    <button type="button" class="ui-btn ui-btn-secondary ui-btn-sm" (click)="ouvrirModification(role)">
                      Modifier
                    </button>
                    @if (!role.systeme) {
                      @if (role.statut === 'actif') {
                        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="changerStatut(role, 'archive')">
                          Archiver
                        </button>
                      } @else {
                        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="changerStatut(role, 'actif')">
                          Restaurer
                        </button>
                      }
                      <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm danger" (click)="supprimer(role)">
                        Supprimer
                      </button>
                    }
                  </div>
                }
              </header>

              @if (role.description) {
                <p class="ui-muted">{{ role.description }}</p>
              }

              <table class="ui-table entrees">
                <caption class="visually-hidden">Entrées du rôle {{ role.nom }}</caption>
                <thead>
                  <tr>
                    <th scope="col">Espace</th>
                    <th scope="col">Permissions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (entree of role.entrees; track entree.id) {
                    <tr>
                      <td>
                        {{ libelle(entree) }}
                        @if (entree.statut === 'invalide') {
                          <span class="ui-badge ui-badge-danger">Espace supprimé</span>
                        } @else if (entree.espace_statut === 'inactif') {
                          <span class="ui-badge ui-badge-warning">Espace inactif</span>
                        }
                      </td>
                      <td>
                        @for (code of entree.permissions; track code) {
                          <span class="ui-chip">{{ libellePermission(code) }}</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </article>
          }
        </div>

        <app-pagination [page]="page()" [pageSize]="limite" [total]="total()" (pageChange)="changerPage($event)" />
      }
    </div>
  `,
  styles: `
    .liste {
      display: flex;
      flex-direction: column;
      gap: 1rem;
      margin-bottom: 1.5rem;
    }

    .role.archive {
      opacity: 0.75;
    }

    .role-entete {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 0.5rem;
    }

    .role-nom {
      margin: 0 0 0.4rem;
      font-size: 1.05rem;
      font-weight: 700;
    }

    .role-badges {
      display: flex;
      gap: 0.35rem;
      flex-wrap: wrap;
    }

    .entrees {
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
export class RolesPageComponent implements OnInit {
  private readonly rolesApi = inject(RolesApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly session = inject(SessionService);
  private readonly dialog = inject(Dialog);
  private readonly confirmation = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);

  protected readonly limite = 10;
  protected readonly roles = signal<Role[]>([]);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly chargement = signal(false);
  protected readonly recherche = signal('');
  protected readonly filtreEcole = signal('');
  protected readonly filtreStatut = signal<StatutRole | ''>('');
  protected readonly ecoles = signal<EcoleOption[]>([]);
  private readonly permissions = signal<PermissionCatalogue[]>([]);

  /** Écoles où l'utilisateur peut créer ou modifier des rôles. */
  protected readonly ecolesGerees = computed(() =>
    this.ecoles().filter((e) => this.session.peutDansEcole('gerer_roles', e.id)),
  );

  private minuterieRecherche: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    forkJoin({ ecoles: this.referentiels.ecoles(), permissions: this.referentiels.permissions() }).subscribe({
      next: ({ ecoles, permissions }) => {
        this.ecoles.set(ecoles);
        this.permissions.set(permissions);
      },
    });
    this.charger();
  }

  protected charger(): void {
    this.chargement.set(true);
    this.rolesApi
      .lister({
        page: this.page(),
        limit: this.limite,
        recherche: this.recherche(),
        ecole_id: this.filtreEcole() || undefined,
        statut: this.filtreStatut(),
      })
      .subscribe({
        next: (res) => {
          this.roles.set(res.data);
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
      this.charger();
    }, 350);
  }

  protected filtrerEcole(ecoleId: string): void {
    this.filtreEcole.set(ecoleId);
    this.page.set(1);
    this.charger();
  }

  protected filtrerStatut(statut: StatutRole | ''): void {
    this.filtreStatut.set(statut);
    this.page.set(1);
    this.charger();
  }

  protected changerPage(page: number): void {
    this.page.set(page);
    this.charger();
  }

  protected peutModifier(role: Role): boolean {
    return role.modifiable && this.session.peutDansEcole('gerer_roles', role.ecole_id);
  }

  protected nomEcole(ecoleId: string | null): string {
    if (!ecoleId) return 'Toutes les écoles';
    return this.ecoles().find((e) => e.id === ecoleId)?.nom ?? 'École';
  }

  protected libelle(entree: EntreeRole): string {
    return libelleEntree(entree);
  }

  protected libellePermission(code: string): string {
    return this.permissions().find((p) => p.code === code)?.libelle ?? code;
  }

  protected ouvrirCreation(): void {
    this.ouvrirFormulaire(null);
  }

  protected ouvrirModification(role: Role): void {
    this.ouvrirFormulaire(role);
  }

  protected async changerStatut(role: Role, statut: StatutRole): Promise<void> {
    const archiver = statut === 'archive';
    const ok = await this.confirmation.ask({
      title: archiver ? 'Archiver le rôle ?' : 'Restaurer le rôle ?',
      message: archiver
        ? `« ${role.nom} » ne sera plus proposé pour de nouvelles attributions. Les personnes qui l’ont déjà gardent leurs droits.`
        : `« ${role.nom} » pourra de nouveau être attribué.`,
      confirmLabel: archiver ? 'Archiver' : 'Restaurer',
    });
    if (!ok) return;
    this.rolesApi.changerStatut(role.id, statut).subscribe({
      next: () => {
        this.toast.success(archiver ? 'Rôle archivé.' : 'Rôle restauré.');
        this.charger();
      },
    });
  }

  protected async supprimer(role: Role): Promise<void> {
    const ok = await this.confirmation.ask({
      title: 'Supprimer le rôle ?',
      message: `« ${role.nom} » sera définitivement supprimé. Ce n’est possible que s’il n’est plus attribué à personne.`,
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) return;
    this.rolesApi.supprimer(role.id).subscribe({
      next: () => {
        this.toast.success('Rôle supprimé.');
        this.charger();
      },
    });
  }

  private ouvrirFormulaire(role: Role | null): void {
    const ref = this.dialog.open<Role | null, RoleFormModalData>(RoleFormModalComponent, {
      data: {
        role,
        ecoles: role ? this.ecoles() : this.ecolesGerees(),
        ecoleParDefaut: this.filtreEcole() || null,
        permissions: this.permissions(),
      },
    });
    ref.closed.subscribe((resultat) => {
      if (resultat) {
        this.toast.success(role ? `Rôle « ${resultat.nom} » modifié.` : `Rôle « ${resultat.nom} » créé.`);
        this.charger();
      }
    });
  }
}
