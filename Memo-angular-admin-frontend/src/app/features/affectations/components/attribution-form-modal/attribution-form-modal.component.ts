import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { forkJoin } from 'rxjs';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { EcoleOption, EspaceOption, PermissionCatalogue, Role } from '@core/models/referentiels';
import { Permission } from '@core/models/permission';
import { AffectationsApiService } from '../../services/affectations-api.service';
import { Attribution, PersonneResume } from '../../models/affectation';

export interface AttributionFormModalData {
  personne: PersonneResume;
  /** Écoles où l'utilisateur connecté gère les utilisateurs. */
  ecoles: EcoleOption[];
  permissions: PermissionCatalogue[];
}

/**
 * Attribuer un rôle à une personne : l'école où il s'applique, le rôle, l'espace variable
 * éventuel et les permissions retirées pour cette personne seulement.
 */
@Component({
  selector: 'app-attribution-form-modal',
  imports: [FormsModule],
  host: { class: 'ui-modal' },
  template: `
    <div class="ui-modal-header">
      <div>
        <h2 id="titre-attribution">Attribuer un rôle</h2>
        <p>À {{ data.personne.prenom ? data.personne.prenom + ' ' : '' }}{{ data.personne.nom }} ({{ data.personne.email }})</p>
      </div>
      <button type="button" class="ui-modal-close" (click)="fermer()" aria-label="Fermer">&times;</button>
    </div>

    <form class="ui-modal-body" (ngSubmit)="enregistrer()" aria-labelledby="titre-attribution">
      <div class="ui-field">
        <label class="ui-label" for="a-ecole">École où le rôle s’applique <span class="ui-required">*</span></label>
        <select id="a-ecole" name="ecole" class="ui-select" [ngModel]="ecoleId()" (ngModelChange)="changerEcole($event)">
          <option value="" disabled>Choisir une école</option>
          @for (ecole of data.ecoles; track ecole.id) {
            <option [value]="ecole.id">{{ ecole.nom }}</option>
          }
        </select>
        <p class="ui-help">Une personne peut recevoir des rôles dans plusieurs écoles (un rôle par école).</p>
      </div>

      @if (chargement()) {
        <div class="ui-spinner" aria-label="Chargement"></div>
      } @else if (ecoleId()) {
        <div class="ui-field">
          <label class="ui-label" for="a-role">Rôle <span class="ui-required">*</span></label>
          <select id="a-role" name="role" class="ui-select" [ngModel]="roleId()" (ngModelChange)="changerRole($event)">
            <option value="" disabled>Choisir un rôle</option>
            @for (role of rolesProposes(); track role.id) {
              <option [value]="role.id">{{ role.nom }}{{ role.systeme ? ' (système)' : '' }}</option>
            }
          </select>
        </div>

        @if (roleChoisi(); as role) {
          @if (role.a_espace_variable) {
            <div class="ui-field">
              <label class="ui-label" for="a-espace">Espace <span class="ui-required">*</span></label>
              <select id="a-espace" name="espace" class="ui-select" [ngModel]="espaceId()" (ngModelChange)="espaceId.set($event)">
                <option value="" disabled>Choisir un espace</option>
                @for (espace of espacesActifs(); track espace.id) {
                  <option [value]="espace.id">{{ espace.nom }}</option>
                }
              </select>
            </div>
          }

          <fieldset class="permissions">
            <legend class="ui-label">Permissions accordées</legend>
            <p class="ui-help">Décochez une permission pour la retirer à cette personne seulement.</p>
            @for (code of permissionsDuRole(); track code) {
              <label class="ui-checkbox">
                <input type="checkbox" [checked]="!exclues().includes(code)" (change)="basculer(code)" />
                <span>{{ libelle(code) }}</span>
              </label>
            }
          </fieldset>
        }
      }

      @if (erreur(); as message) {
        <p class="ui-help">{{ message }}</p>
      }

      <div class="ui-modal-footer pied">
        <button type="button" class="ui-btn ui-btn-secondary" (click)="fermer()">Annuler</button>
        <button type="submit" class="ui-btn ui-btn-primary" [disabled]="!!erreur() || enregistrement()">
          {{ enregistrement() ? 'Attribution…' : 'Attribuer' }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .permissions {
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 0.75rem 1rem;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 0.4rem;
    }

    .pied {
      padding: 1rem 0 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttributionFormModalComponent implements OnInit {
  protected readonly data = inject<AttributionFormModalData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<Attribution | null>>(DialogRef);
  private readonly api = inject(AffectationsApiService);
  private readonly referentiels = inject(ReferentielsApiService);

  private readonly ecoleRattachement = this.data.personne.ecole?.id ?? null;

  protected readonly ecoleId = signal(
    this.ecoleRattachement && this.data.ecoles.some((e) => e.id === this.ecoleRattachement)
      ? this.ecoleRattachement
      : this.data.ecoles.length === 1
        ? this.data.ecoles[0].id
        : '',
  );
  protected readonly roleId = signal('');
  protected readonly espaceId = signal('');
  protected readonly exclues = signal<Permission[]>([]);
  protected readonly roles = signal<Role[]>([]);
  protected readonly espaces = signal<EspaceOption[]>([]);
  protected readonly chargement = signal(false);
  protected readonly enregistrement = signal(false);

  /**
   * Le rôle Administrateur école ne s'applique qu'à l'école de rattachement de la personne :
   * il n'est proposé que si l'école choisie est la sienne.
   */
  protected readonly rolesProposes = computed(() =>
    this.roles().filter((r) => r.code_systeme !== 'admin_ecole' || this.ecoleId() === this.ecoleRattachement),
  );
  protected readonly roleChoisi = computed(() => this.roles().find((r) => r.id === this.roleId()) ?? null);
  protected readonly espacesActifs = computed(() => this.espaces().filter((e) => e.statut === 'actif'));
  protected readonly permissionsDuRole = computed<Permission[]>(() => {
    const role = this.roleChoisi();
    return role ? [...new Set(role.entrees.flatMap((e) => e.permissions))] : [];
  });

  protected readonly erreur = computed<string | null>(() => {
    if (!this.ecoleId()) return 'Choisissez une école.';
    const role = this.roleChoisi();
    if (!role) return 'Choisissez un rôle.';
    if (role.a_espace_variable && !this.espaceId()) return 'Choisissez l’espace.';
    if (this.permissionsDuRole().every((p) => this.exclues().includes(p))) return 'Conservez au moins une permission.';
    return null;
  });

  private readonly libelles = new Map(this.data.permissions.map((p) => [p.code, p.libelle]));

  ngOnInit(): void {
    if (this.ecoleId()) this.charger(this.ecoleId());
  }

  protected changerEcole(ecoleId: string): void {
    this.ecoleId.set(ecoleId);
    this.roleId.set('');
    this.espaceId.set('');
    this.exclues.set([]);
    this.charger(ecoleId);
  }

  protected changerRole(roleId: string): void {
    this.roleId.set(roleId);
    this.espaceId.set('');
    this.exclues.set([]);
  }

  protected basculer(code: Permission): void {
    this.exclues.update((l) => (l.includes(code) ? l.filter((c) => c !== code) : [...l, code]));
  }

  protected libelle(code: string): string {
    return this.libelles.get(code as Permission) ?? code;
  }

  protected enregistrer(): void {
    if (this.erreur() || this.enregistrement()) return;
    this.enregistrement.set(true);
    const role = this.roleChoisi();
    this.api
      .attribuer({
        utilisateur_id: this.data.personne.id,
        role_id: this.roleId(),
        espace_variable_id: role?.a_espace_variable ? this.espaceId() : null,
        permissions_exclues: this.exclues(),
      })
      .subscribe({
        next: (attribution) => this.dialogRef.close(attribution),
        error: () => this.enregistrement.set(false),
      });
  }

  protected fermer(): void {
    this.dialogRef.close(null);
  }

  private charger(ecoleId: string): void {
    this.chargement.set(true);
    forkJoin({
      roles: this.referentiels.rolesAssignables(ecoleId),
      espaces: this.referentiels.espacesDeEcole(ecoleId),
    }).subscribe({
      next: ({ roles, espaces }) => {
        this.roles.set(roles);
        this.espaces.set(espaces);
        this.chargement.set(false);
      },
      error: () => this.chargement.set(false),
    });
  }
}
