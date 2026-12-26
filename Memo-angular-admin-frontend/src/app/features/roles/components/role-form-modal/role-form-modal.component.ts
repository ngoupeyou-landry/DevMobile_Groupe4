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
import { Observable } from 'rxjs';
import { ReferentielsApiService } from '@core/services/referentiels-api.service';
import { EcoleOption, EspaceOption } from '@core/models/referentiels';
import { Permission } from '@core/models/permission';
import { RolesApiService } from '../../services/roles-api.service';
import { EntreeRoleForm, PermissionCatalogue, Role } from '../../models/role';

export interface RoleFormModalData {
  role?: Role | null;
  /** Écoles où l'utilisateur peut gérer les rôles. */
  ecoles: EcoleOption[];
  ecoleParDefaut?: string | null;
  permissions: PermissionCatalogue[];
}

interface EntreeEdition {
  cle: number;
  mode_espace: 'fixe' | 'variable';
  espace_id: string;
  permissions: Permission[];
}

let compteurEntrees = 0;

/**
 * Création et modification d'un rôle : nom, école, et ses entrées (un espace fixe ou variable,
 * avec des permissions). La fenêtre enregistre elle-même et ne se ferme qu'en cas de succès.
 */
@Component({
  selector: 'app-role-form-modal',
  imports: [FormsModule],
  host: { class: 'ui-modal ui-modal-large' },
  template: `
    <div class="ui-modal-header">
      <div>
        <h2 id="titre-role">{{ estModification ? 'Modifier le rôle' : 'Nouveau rôle' }}</h2>
        <p>Un rôle est un modèle : il n’accorde aucun droit tant qu’il n’est pas attribué à une personne.</p>
      </div>
      <button type="button" class="ui-modal-close" (click)="fermer()" aria-label="Fermer">&times;</button>
    </div>

    <form class="ui-modal-body" (ngSubmit)="enregistrer()" aria-labelledby="titre-role">
      <div class="ui-grid-2">
        <div class="ui-field">
          <label class="ui-label" for="role-nom">Nom <span class="ui-required">*</span></label>
          <input
            id="role-nom"
            name="nom"
            class="ui-input"
            maxlength="150"
            placeholder="Ex : Personnel, Élève de 4C…"
            [ngModel]="nom()"
            (ngModelChange)="nom.set($event)"
            required
          />
        </div>

        <div class="ui-field">
          <label class="ui-label" for="role-ecole">École <span class="ui-required">*</span></label>
          <select
            id="role-ecole"
            name="ecole"
            class="ui-select"
            [ngModel]="ecoleId()"
            (ngModelChange)="changerEcole($event)"
            [disabled]="estModification"
          >
            <option value="" disabled>Choisir une école</option>
            @for (ecole of data.ecoles; track ecole.id) {
              <option [value]="ecole.id">{{ ecole.nom }}</option>
            }
          </select>
          @if (estModification) {
            <p class="ui-help">L’école d’un rôle ne change pas.</p>
          }
        </div>

        <div class="ui-field ui-span-2">
          <label class="ui-label" for="role-description">Description</label>
          <textarea
            id="role-description"
            name="description"
            class="ui-textarea"
            rows="2"
            [ngModel]="description()"
            (ngModelChange)="description.set($event)"
          ></textarea>
        </div>
      </div>

      <p class="ui-section-title">Entrées du rôle</p>
      <p class="ui-help">
        Chaque entrée associe un espace à des permissions. Un espace « variable » est choisi au moment où le rôle
        est attribué (par exemple la classe d’un enseignant). Un rôle contient au plus une entrée variable.
        Seule « Interroger » donne aussi accès aux documents des espaces parents.
      </p>

      @if (chargementEspaces()) {
        <div class="ui-spinner" aria-label="Chargement des espaces"></div>
      }

      @for (entree of entrees(); track entree.cle; let i = $index) {
        <fieldset class="entree">
          <legend class="visually-hidden">Entrée {{ i + 1 }}</legend>
          <div class="entree-ligne">
            <div class="ui-field">
              <label class="ui-label" [for]="'mode-' + entree.cle">Espace</label>
              <select
                class="ui-select"
                [id]="'mode-' + entree.cle"
                [name]="'mode-' + entree.cle"
                [ngModel]="entree.mode_espace"
                (ngModelChange)="modifierEntree(entree.cle, { mode_espace: $event, espace_id: '' })"
              >
                <option value="fixe">Un espace précis</option>
                <option value="variable">Choisi à l’attribution (variable)</option>
              </select>
            </div>

            @if (entree.mode_espace === 'fixe') {
              <div class="ui-field grandir">
                <label class="ui-label" [for]="'espace-' + entree.cle">Espace visé</label>
                <select
                  class="ui-select"
                  [id]="'espace-' + entree.cle"
                  [name]="'espace-' + entree.cle"
                  [ngModel]="entree.espace_id"
                  (ngModelChange)="modifierEntree(entree.cle, { espace_id: $event })"
                  [disabled]="!ecoleId()"
                >
                  <option value="" disabled>{{ ecoleId() ? 'Choisir un espace' : 'Choisissez d’abord une école' }}</option>
                  @for (espace of espaces(); track espace.id) {
                    <option [value]="espace.id" [disabled]="espace.statut !== 'actif'">
                      {{ espace.nom }}{{ espace.role_systeme ? ' (système)' : '' }}{{ espace.statut !== 'actif' ? ' — inactif' : '' }}
                    </option>
                  }
                </select>
              </div>
            } @else {
              <p class="ui-muted grandir variable">L’espace sera demandé à chaque attribution du rôle.</p>
            }

            <button
              type="button"
              class="ui-btn ui-btn-ghost ui-btn-sm"
              (click)="retirerEntree(entree.cle)"
              [disabled]="entrees().length === 1"
              [attr.aria-label]="'Retirer l’entrée ' + (i + 1)"
            >
              Retirer
            </button>
          </div>

          <div class="permissions" role="group" [attr.aria-label]="'Permissions de l’entrée ' + (i + 1)">
            @for (perm of permissionsProposees; track perm.code) {
              <label class="ui-checkbox" [title]="perm.description ?? ''">
                <input
                  type="checkbox"
                  [checked]="entree.permissions.includes(perm.code)"
                  (change)="basculerPermission(entree.cle, perm.code)"
                />
                <span>
                  {{ perm.libelle }}
                  <span class="ui-muted">({{ perm.portee === 'espace' ? 'espace' : 'école' }})</span>
                </span>
              </label>
            }
          </div>
        </fieldset>
      }

      <div>
        <button type="button" class="ui-btn ui-btn-secondary ui-btn-sm" (click)="ajouterEntree()">
          + Ajouter une entrée
        </button>
      </div>

      @if (erreurValidation(); as erreur) {
        <p class="ui-alert ui-alert-warning" role="alert">{{ erreur }}</p>
      }

      <div class="ui-modal-footer pied">
        <button type="button" class="ui-btn ui-btn-secondary" (click)="fermer()">Annuler</button>
        <button type="submit" class="ui-btn ui-btn-primary" [disabled]="!!erreurValidation() || enregistrement()">
          {{ enregistrement() ? 'Enregistrement…' : 'Enregistrer' }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .entree {
      border: 1px solid var(--color-border);
      border-radius: var(--radius-md);
      padding: 0.85rem 1rem;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
    }

    .entree-ligne {
      display: flex;
      gap: 0.75rem;
      align-items: flex-end;
      flex-wrap: wrap;
    }

    .grandir {
      flex: 1;
      min-width: 200px;
    }

    .variable {
      margin: 0 0 0.6rem;
    }

    .permissions {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 0.4rem 1rem;
    }

    .pied {
      padding: 1rem 0 0;
      margin-top: 0.25rem;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleFormModalComponent implements OnInit {
  protected readonly data = inject<RoleFormModalData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<Role | null>>(DialogRef);
  private readonly rolesApi = inject(RolesApiService);
  private readonly referentiels = inject(ReferentielsApiService);

  protected readonly estModification = !!this.data.role;
  /** Les permissions de portée plateforme sont réservées à l'Administrateur plateforme. */
  protected readonly permissionsProposees = this.data.permissions.filter((p) => p.portee !== 'plateforme');

  protected readonly nom = signal(this.data.role?.nom ?? '');
  protected readonly description = signal(this.data.role?.description ?? '');
  protected readonly ecoleId = signal(
    this.data.role?.ecole_id ?? this.data.ecoleParDefaut ?? (this.data.ecoles.length === 1 ? this.data.ecoles[0].id : ''),
  );
  protected readonly espaces = signal<EspaceOption[]>([]);
  protected readonly chargementEspaces = signal(false);
  protected readonly enregistrement = signal(false);
  protected readonly entrees = signal<EntreeEdition[]>(this.entreesInitiales());

  protected readonly erreurValidation = computed<string | null>(() => {
    if (!this.nom().trim()) return 'Le nom du rôle est obligatoire.';
    if (!this.ecoleId()) return 'Choisissez l’école du rôle.';
    const entrees = this.entrees();
    if (entrees.length === 0) return 'Ajoutez au moins une entrée.';
    if (entrees.filter((e) => e.mode_espace === 'variable').length > 1) {
      return 'Un rôle ne peut contenir qu’une seule entrée à espace variable.';
    }
    if (entrees.some((e) => e.mode_espace === 'fixe' && !e.espace_id)) {
      return 'Choisissez l’espace de chaque entrée fixe.';
    }
    const fixes = entrees.filter((e) => e.mode_espace === 'fixe').map((e) => e.espace_id);
    if (new Set(fixes).size !== fixes.length) return 'Un même espace ne peut apparaître que dans une entrée.';
    if (entrees.some((e) => e.permissions.length === 0)) return 'Chaque entrée doit avoir au moins une permission.';
    return null;
  });

  ngOnInit(): void {
    if (this.ecoleId()) {
      this.chargerEspaces(this.ecoleId());
    }
  }

  protected changerEcole(ecoleId: string): void {
    this.ecoleId.set(ecoleId);
    // Les espaces fixes appartiennent à l'ancienne école : on les vide
    this.entrees.update((liste) => liste.map((e) => ({ ...e, espace_id: '' })));
    this.chargerEspaces(ecoleId);
  }

  protected ajouterEntree(): void {
    this.entrees.update((liste) => [...liste, this.nouvelleEntree()]);
  }

  protected retirerEntree(cle: number): void {
    this.entrees.update((liste) => liste.filter((e) => e.cle !== cle));
  }

  protected modifierEntree(cle: number, changements: Partial<EntreeEdition>): void {
    this.entrees.update((liste) => liste.map((e) => (e.cle === cle ? { ...e, ...changements } : e)));
  }

  protected basculerPermission(cle: number, code: Permission): void {
    this.entrees.update((liste) =>
      liste.map((e) => {
        if (e.cle !== cle) return e;
        const permissions = e.permissions.includes(code)
          ? e.permissions.filter((p) => p !== code)
          : [...e.permissions, code];
        return { ...e, permissions };
      }),
    );
  }

  protected enregistrer(): void {
    if (this.erreurValidation() || this.enregistrement()) return;
    this.enregistrement.set(true);

    const entrees: EntreeRoleForm[] = this.entrees().map((e) => ({
      mode_espace: e.mode_espace,
      espace_id: e.mode_espace === 'fixe' ? e.espace_id : null,
      permissions: e.permissions,
    }));
    const commun = { nom: this.nom().trim(), description: this.description().trim() || null, entrees };

    const requete: Observable<Role> = this.data.role
      ? this.rolesApi.modifier(this.data.role.id, commun)
      : this.rolesApi.creer({ ...commun, ecole_id: this.ecoleId() });

    requete.subscribe({
      next: (role) => this.dialogRef.close(role),
      // Le message d'erreur est affiché par l'intercepteur ; la fenêtre reste ouverte
      error: () => this.enregistrement.set(false),
    });
  }

  protected fermer(): void {
    this.dialogRef.close(null);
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

  private entreesInitiales(): EntreeEdition[] {
    const role = this.data.role;
    if (!role) return [this.nouvelleEntree()];
    return role.entrees
      .filter((e) => e.mode_espace === 'fixe' || e.mode_espace === 'variable')
      .map((e) => ({
        cle: ++compteurEntrees,
        mode_espace: e.mode_espace as 'fixe' | 'variable',
        espace_id: e.espace_id ?? '',
        permissions: [...e.permissions],
      }));
  }

  private nouvelleEntree(): EntreeEdition {
    return { cle: ++compteurEntrees, mode_espace: 'fixe', espace_id: '', permissions: ['interroger'] };
  }
}
