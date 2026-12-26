import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Dialog } from '@angular/cdk/dialog';
import { forkJoin } from 'rxjs';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { SessionService } from '@core/services/session.service';
import { EcoleOption, PermissionCatalogue } from '@core/models/referentiels';
import { ConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { ToastService } from '@shared/ui/toast/toast.service';
import { PaginationComponent } from '@shared/ui/pagination/pagination.component';
import { DateFormatPipe } from '@shared/pipes/date-format.pipe';
import { UtilisateursApiService } from '../services/utilisateurs-api.service';
import {
  StatutUtilisateur,
  Utilisateur,
  UtilisateursStatistiques,
  classeStatutUtilisateur,
  libelleStatutUtilisateur,
} from '../models/utilisateur';
import {
  UtilisateurFormModalComponent,
  UtilisateurFormModalData,
} from '../components/utilisateur-form-modal/utilisateur-form-modal.component';
import { UtilisateurEditModalComponent } from '../components/utilisateur-edit-modal/utilisateur-edit-modal.component';
import {
  ActionDetailUtilisateur,
  UtilisateurDetailModalComponent,
} from '../components/utilisateur-detail-modal/utilisateur-detail-modal.component';

/**
 * Gestion des comptes : liste filtrée et paginée, création avec rôle, modification,
 * suspension, réactivation et suppression logique.
 */
@Component({
  selector: 'app-utilisateurs-page',
  imports: [FormsModule, PaginationComponent, DateFormatPipe],
  template: `
    <div class="ui-page">
      <header class="ui-page-header">
        <div>
          <span class="ui-tag">Gestion des utilisateurs</span>
          <h1 class="ui-title">Utilisateurs</h1>
          <p class="ui-subtitle">
            Un compte ne donne accès à aucun document par lui-même : les droits viennent du rôle attribué.
          </p>
        </div>
        <button type="button" class="ui-btn ui-btn-primary" (click)="ouvrirCreation()" [disabled]="ecoles().length === 0">
          + Nouvel utilisateur
        </button>
      </header>

      <section class="ui-stats" aria-label="Indicateurs">
        <div class="ui-card ui-stat">
          <span class="ui-stat-label">Comptes</span>
          <span class="ui-stat-value">{{ stats()?.total ?? '—' }}</span>
        </div>
        <div class="ui-card ui-stat">
          <span class="ui-stat-label">Actifs</span>
          <span class="ui-stat-value">{{ stats()?.actifs ?? '—' }}</span>
        </div>
        <div class="ui-card ui-stat">
          <span class="ui-stat-label">Invités (jamais connectés)</span>
          <span class="ui-stat-value">{{ stats()?.invites ?? '—' }}</span>
        </div>
        <div class="ui-card ui-stat">
          <span class="ui-stat-label">Suspendus</span>
          <span class="ui-stat-value">{{ stats()?.suspendus ?? '—' }}</span>
        </div>
      </section>

      <section class="ui-filters" aria-label="Filtres">
        <div class="ui-field ui-field-grow">
          <label class="ui-label" for="f-recherche">Recherche</label>
          <input
            id="f-recherche"
            class="ui-input"
            placeholder="Nom, prénom ou email…"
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
            <option value="actif">Actif</option>
            <option value="invite">Invité</option>
            <option value="suspendu">Suspendu</option>
          </select>
        </div>
      </section>

      @if (chargement()) {
        <div class="ui-spinner" aria-label="Chargement"></div>
      } @else if (utilisateurs().length === 0) {
        <div class="ui-card ui-empty">
          <h3>Aucun utilisateur</h3>
          <p>Aucun compte ne correspond aux filtres.</p>
        </div>
      } @else {
        <div class="ui-table-wrap">
          <table class="ui-table">
            <caption class="visually-hidden">Liste des utilisateurs</caption>
            <thead>
              <tr>
                <th scope="col">Personne</th>
                <th scope="col">École</th>
                <th scope="col">Rôles</th>
                <th scope="col">Statut</th>
                <th scope="col">Dernière connexion</th>
                <th scope="col"><span class="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              @for (u of utilisateurs(); track u.id) {
                <tr>
                  <td>
                    <button type="button" class="ui-btn-link" (click)="ouvrirDetail(u)">
                      {{ u.prenom ? u.prenom + ' ' : '' }}{{ u.nom }}
                    </button>
                    <div class="ui-muted">{{ u.email }}</div>
                  </td>
                  <td>{{ u.ecole.nom }}</td>
                  <td>
                    @for (role of u.roles; track role.attribution_id) {
                      <span class="ui-chip">{{ role.nom }}</span>
                    } @empty {
                      <span class="ui-muted">Aucun</span>
                    }
                  </td>
                  <td>
                    <span [class]="'ui-badge ' + classeStatut(u.statut)">{{ libelleStatut(u.statut) }}</span>
                    @if (u.hors_domaine) {
                      <span class="ui-badge ui-badge-warning" title="Créé avec une adresse hors du domaine de l’école">
                        Hors domaine
                      </span>
                    }
                  </td>
                  <td class="ui-muted">{{ u.derniere_connexion_a ? (u.derniere_connexion_a | dateFormat) : 'Jamais' }}</td>
                  <td>
                    <div class="ui-actions">
                      <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="ouvrirEdition(u)">Modifier</button>
                      @if (u.id !== moi()) {
                        @if (u.statut === 'suspendu') {
                          <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="reactiver(u)">Réactiver</button>
                        } @else {
                          <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="suspendre(u)">Suspendre</button>
                        }
                        <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm danger" (click)="supprimer(u)">
                          Supprimer
                        </button>
                      }
                    </div>
                  </td>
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
    .danger {
      color: var(--color-danger);
    }

    .pagination {
      margin-top: 1rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UtilisateursPageComponent implements OnInit {
  private readonly api = inject(UtilisateursApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly session = inject(SessionService);
  private readonly dialog = inject(Dialog);
  private readonly confirmation = inject(ConfirmDialogService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly limite = 10;
  protected readonly utilisateurs = signal<Utilisateur[]>([]);
  protected readonly stats = signal<UtilisateursStatistiques | null>(null);
  protected readonly total = signal(0);
  protected readonly page = signal(1);
  protected readonly chargement = signal(false);
  protected readonly recherche = signal('');
  protected readonly filtreEcole = signal('');
  protected readonly filtreStatut = signal<StatutUtilisateur | ''>('');
  private readonly toutesEcoles = signal<EcoleOption[]>([]);
  private readonly permissions = signal<PermissionCatalogue[]>([]);

  /** Écoles où l'utilisateur connecté gère les comptes. */
  protected readonly ecoles = computed(() =>
    this.toutesEcoles().filter((e) => this.session.peutDansEcole('gerer_utilisateurs', e.id)),
  );
  protected readonly moi = computed(() => this.session.utilisateur()?.id ?? null);

  private minuterieRecherche: ReturnType<typeof setTimeout> | null = null;

  ngOnInit(): void {
    forkJoin({ ecoles: this.referentiels.ecoles(), permissions: this.referentiels.permissions() }).subscribe({
      next: ({ ecoles, permissions }) => {
        this.toutesEcoles.set(ecoles);
        this.permissions.set(permissions);
      },
    });
    this.rafraichir();
  }

  protected rafraichir(): void {
    this.charger();
    this.api.statistiques().subscribe({ next: (s) => this.stats.set(s) });
  }

  protected charger(): void {
    this.chargement.set(true);
    this.api
      .lister({
        page: this.page(),
        limit: this.limite,
        recherche: this.recherche(),
        ecole_id: this.filtreEcole() || undefined,
        statut: this.filtreStatut(),
      })
      .subscribe({
        next: (res) => {
          this.utilisateurs.set(res.data);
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

  protected filtrerStatut(statut: StatutUtilisateur | ''): void {
    this.filtreStatut.set(statut);
    this.page.set(1);
    this.charger();
  }

  protected changerPage(page: number): void {
    this.page.set(page);
    this.charger();
  }

  protected libelleStatut(statut: StatutUtilisateur): string {
    return libelleStatutUtilisateur(statut);
  }

  protected classeStatut(statut: StatutUtilisateur): string {
    return classeStatutUtilisateur(statut);
  }

  protected ouvrirCreation(): void {
    const ref = this.dialog.open<Utilisateur | null, UtilisateurFormModalData>(UtilisateurFormModalComponent, {
      data: {
        ecoles: this.ecoles(),
        ecoleParDefaut: this.filtreEcole() || null,
        estAdminPlateforme: this.session.estAdminPlateforme(),
        permissions: this.permissions(),
      },
    });
    ref.closed.subscribe((cree) => {
      if (cree) {
        this.toast.success(`Compte ${cree.email} créé.`);
        this.rafraichir();
      }
    });
  }

  protected ouvrirEdition(utilisateur: Utilisateur): void {
    const ref = this.dialog.open<Utilisateur | null, Utilisateur>(UtilisateurEditModalComponent, { data: utilisateur });
    ref.closed.subscribe((modifie) => {
      if (modifie) {
        this.toast.success('Compte modifié.');
        this.charger();
      }
    });
  }

  protected ouvrirDetail(utilisateur: Utilisateur): void {
    const ref = this.dialog.open<ActionDetailUtilisateur | null, Utilisateur>(UtilisateurDetailModalComponent, {
      data: utilisateur,
    });
    ref.closed.subscribe((action) => {
      if (action === 'modifier') this.ouvrirEdition(utilisateur);
      if (action === 'affectations') {
        void this.router.navigate(['/affectations'], { queryParams: { utilisateur: utilisateur.id } });
      }
    });
  }

  protected async suspendre(u: Utilisateur): Promise<void> {
    const ok = await this.confirmation.ask({
      title: 'Suspendre le compte ?',
      message: `${u.email} sera déconnecté et ne pourra plus interroger aucun document. Ses rôles sont conservés et seront rétablis à la réactivation.`,
      confirmLabel: 'Suspendre',
      danger: true,
    });
    if (!ok) return;
    this.api.changerStatut(u.id, 'suspendu').subscribe({
      next: () => {
        this.toast.success('Compte suspendu.');
        this.rafraichir();
      },
    });
  }

  protected async reactiver(u: Utilisateur): Promise<void> {
    const ok = await this.confirmation.ask({
      title: 'Réactiver le compte ?',
      message: `${u.email} retrouvera les rôles qu’il avait au moment de la suspension.`,
      confirmLabel: 'Réactiver',
    });
    if (!ok) return;
    this.api.changerStatut(u.id, 'actif').subscribe({
      next: () => {
        this.toast.success('Compte réactivé.');
        this.rafraichir();
      },
    });
  }

  protected async supprimer(u: Utilisateur): Promise<void> {
    const ok = await this.confirmation.ask({
      title: 'Supprimer le compte ?',
      message: `${u.email} ne pourra plus se connecter et tous ses droits seront révoqués. L’historique est conservé.`,
      confirmLabel: 'Supprimer',
      danger: true,
    });
    if (!ok) return;
    this.api.supprimer(u.id).subscribe({
      next: () => {
        this.toast.success('Compte supprimé.');
        this.rafraichir();
      },
    });
  }
}
