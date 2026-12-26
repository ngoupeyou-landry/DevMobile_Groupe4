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
import { ConfirmDialogService } from '@shared/ui/confirm-dialog/confirm-dialog.service';
import { codeErreurApi, messageApi } from '@shared/utils/error-message.util';
import { UtilisateursApiService } from '../../services/utilisateurs-api.service';
import { CreationUtilisateurForm, Utilisateur } from '../../models/utilisateur';

export interface UtilisateurFormModalData {
  /** Écoles où l'utilisateur connecté peut gérer les comptes. */
  ecoles: EcoleOption[];
  ecoleParDefaut?: string | null;
  estAdminPlateforme: boolean;
  permissions: PermissionCatalogue[];
}

const CODE_HORS_DOMAINE = 'CONFIRMATION_HORS_DOMAINE_REQUISE';

/**
 * Création d'un compte avec son rôle (README Écoles, 6.1) : email, école de rattachement, rôle,
 * espace variable éventuel et permissions retirées. Si l'adresse n'est pas dans le domaine
 * Google de l'école, le serveur refuse et l'administrateur doit confirmer explicitement.
 */
@Component({
  selector: 'app-utilisateur-form-modal',
  imports: [FormsModule],
  host: { class: 'ui-modal' },
  template: `
    <div class="ui-modal-header">
      <div>
        <h2 id="titre-utilisateur">Nouvel utilisateur</h2>
        <p>Le compte est créé au statut « invité » ; il devient actif à sa première connexion Google.</p>
      </div>
      <button type="button" class="ui-modal-close" (click)="fermer()" aria-label="Fermer">&times;</button>
    </div>

    <form class="ui-modal-body" (ngSubmit)="enregistrer()" aria-labelledby="titre-utilisateur">
      <div class="ui-grid-2">
        <div class="ui-field ui-span-2">
          <label class="ui-label" for="u-email">Adresse email <span class="ui-required">*</span></label>
          <input
            id="u-email"
            name="email"
            type="email"
            class="ui-input"
            autocomplete="off"
            placeholder="prenom.nom@ecole.cm"
            [ngModel]="email()"
            (ngModelChange)="email.set($event)"
            required
          />
          @if (avertissementDomaine(); as avertissement) {
            <p class="ui-help avertissement">{{ avertissement }}</p>
          }
        </div>

        <div class="ui-field">
          <label class="ui-label" for="u-nom">Nom <span class="ui-required">*</span></label>
          <input id="u-nom" name="nom" class="ui-input" [ngModel]="nom()" (ngModelChange)="nom.set($event)" required />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="u-prenom">Prénom</label>
          <input id="u-prenom" name="prenom" class="ui-input" [ngModel]="prenom()" (ngModelChange)="prenom.set($event)" />
        </div>

        <div class="ui-field ui-span-2">
          <label class="ui-label" for="u-ecole">École de rattachement <span class="ui-required">*</span></label>
          <select id="u-ecole" name="ecole" class="ui-select" [ngModel]="ecoleId()" (ngModelChange)="changerEcole($event)">
            <option value="" disabled>Choisir une école</option>
            @for (ecole of ecolesActives; track ecole.id) {
              <option [value]="ecole.id">{{ ecole.nom }}{{ ecole.domaine_google ? ' — ' + ecole.domaine_google : '' }}</option>
            }
          </select>
          <p class="ui-help">L’école de rattachement ne pourra plus être modifiée.</p>
        </div>
      </div>

      <p class="ui-section-title">Rôle</p>

      @if (chargementReferentiels()) {
        <div class="ui-spinner" aria-label="Chargement des rôles"></div>
      } @else if (ecoleId()) {
        <div class="ui-field">
          <label class="ui-label" for="u-role">Rôle attribué <span class="ui-required">*</span></label>
          <select id="u-role" name="role" class="ui-select" [ngModel]="roleId()" (ngModelChange)="changerRole($event)">
            <option value="" disabled>Choisir un rôle</option>
            @for (role of roles(); track role.id) {
              <option [value]="role.id">{{ role.nom }}{{ role.systeme ? ' (système)' : '' }}</option>
            }
          </select>
          @if (roles().length === 0) {
            <p class="ui-help">Aucun rôle actif dans cette école : créez-en un dans la page « Rôles et permissions ».</p>
          }
        </div>

        @if (roleChoisi(); as role) {
          @if (role.a_espace_variable) {
            <div class="ui-field">
              <label class="ui-label" for="u-espace">Espace de la personne <span class="ui-required">*</span></label>
              <select
                id="u-espace"
                name="espace"
                class="ui-select"
                [ngModel]="espaceVariableId()"
                (ngModelChange)="espaceVariableId.set($event)"
              >
                <option value="" disabled>Choisir un espace</option>
                @for (espace of espacesActifs(); track espace.id) {
                  <option [value]="espace.id">{{ espace.nom }}</option>
                }
              </select>
              <p class="ui-help">Ce rôle s’applique à un espace choisi pour chaque personne (sa classe, son groupe…).</p>
            </div>
          }

          <fieldset class="permissions">
            <legend class="ui-label">Permissions accordées</legend>
            <p class="ui-help">Décochez une permission pour la retirer à cette personne seulement ; le rôle n’est pas modifié.</p>
            @for (code of permissionsDuRole(); track code) {
              <label class="ui-checkbox">
                <input type="checkbox" [checked]="!exclues().includes(code)" (change)="basculerExclusion(code)" />
                <span>{{ libellePermission(code) }}</span>
              </label>
            }
          </fieldset>

          @if (motDePassePossible()) {
            <div class="ui-field">
              <label class="ui-label" for="u-mdp">Mot de passe (facultatif)</label>
              <input
                id="u-mdp"
                name="mdp"
                type="password"
                class="ui-input"
                autocomplete="new-password"
                [ngModel]="motDePasse()"
                (ngModelChange)="motDePasse.set($event)"
              />
              <p class="ui-help">
                Pour un administrateur qui se connecte par email et mot de passe (12 caractères minimum).
                Laissez vide pour une connexion avec Google.
              </p>
            </div>
          }
        }
      }

      @if (erreurValidation(); as erreur) {
        <p class="ui-help">{{ erreur }}</p>
      }
      @if (erreurServeur(); as erreur) {
        <p class="ui-alert ui-alert-warning" role="alert">{{ erreur }}</p>
      }

      <div class="ui-modal-footer pied">
        <button type="button" class="ui-btn ui-btn-secondary" (click)="fermer()">Annuler</button>
        <button type="submit" class="ui-btn ui-btn-primary" [disabled]="!!erreurValidation() || enregistrement()">
          {{ enregistrement() ? 'Création…' : 'Créer le compte' }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .avertissement {
      color: var(--color-warning);
    }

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
export class UtilisateurFormModalComponent implements OnInit {
  protected readonly data = inject<UtilisateurFormModalData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<Utilisateur | null>>(DialogRef);
  private readonly api = inject(UtilisateursApiService);
  private readonly referentiels = inject(ReferentielsApiService);
  private readonly confirmation = inject(ConfirmDialogService);

  protected readonly ecolesActives = this.data.ecoles.filter((e) => e.statut === 'active');

  protected readonly email = signal('');
  protected readonly nom = signal('');
  protected readonly prenom = signal('');
  protected readonly ecoleId = signal(
    this.data.ecoleParDefaut && this.ecolesActives.some((e) => e.id === this.data.ecoleParDefaut)
      ? this.data.ecoleParDefaut
      : this.ecolesActives.length === 1
        ? this.ecolesActives[0].id
        : '',
  );
  protected readonly roleId = signal('');
  protected readonly espaceVariableId = signal('');
  protected readonly exclues = signal<Permission[]>([]);
  protected readonly motDePasse = signal('');

  protected readonly roles = signal<Role[]>([]);
  protected readonly espaces = signal<EspaceOption[]>([]);
  protected readonly chargementReferentiels = signal(false);
  protected readonly enregistrement = signal(false);
  protected readonly erreurServeur = signal<string | null>(null);

  protected readonly roleChoisi = computed(() => this.roles().find((r) => r.id === this.roleId()) ?? null);
  protected readonly espacesActifs = computed(() => this.espaces().filter((e) => e.statut === 'actif'));
  protected readonly permissionsDuRole = computed<Permission[]>(() => {
    const role = this.roleChoisi();
    return role ? [...new Set(role.entrees.flatMap((e) => e.permissions))] : [];
  });
  protected readonly motDePassePossible = computed(() => {
    const code = this.roleChoisi()?.code_systeme;
    return this.data.estAdminPlateforme && (code === 'admin_plateforme' || code === 'admin_ecole');
  });

  /** Avertissement affiché dès la saisie ; la décision reste celle du serveur. */
  protected readonly avertissementDomaine = computed<string | null>(() => {
    const email = this.email().trim().toLowerCase();
    const ecole = this.data.ecoles.find((e) => e.id === this.ecoleId());
    if (!email.includes('@') || !ecole || this.motDePasse()) return null;
    const domaine = email.split('@')[1];
    if (!ecole.domaine_google) {
      return 'Cette école n’a pas de domaine Google : la création demandera une confirmation.';
    }
    if (domaine && domaine !== ecole.domaine_google.toLowerCase()) {
      return `Cette adresse n’est pas dans le domaine ${ecole.domaine_google} : une confirmation sera demandée.`;
    }
    return null;
  });

  protected readonly erreurValidation = computed<string | null>(() => {
    const email = this.email().trim();
    if (!email || !/^[^\s@]+@[^\s@]+$/.test(email)) return 'Saisissez une adresse email valide.';
    if (!this.nom().trim()) return 'Le nom est obligatoire.';
    if (!this.ecoleId()) return 'Choisissez l’école de rattachement.';
    const role = this.roleChoisi();
    if (!role) return 'Choisissez un rôle.';
    if (role.a_espace_variable && !this.espaceVariableId()) return 'Choisissez l’espace de la personne.';
    if (this.permissionsDuRole().every((p) => this.exclues().includes(p))) {
      return 'Conservez au moins une permission.';
    }
    const mdp = this.motDePasse();
    if (mdp && mdp.length < 12) return 'Le mot de passe doit contenir au moins 12 caractères.';
    return null;
  });

  private readonly permissionsParCode = new Map(this.data.permissions.map((p) => [p.code, p.libelle]));

  ngOnInit(): void {
    if (this.ecoleId()) this.chargerReferentiels(this.ecoleId());
  }

  protected changerEcole(ecoleId: string): void {
    this.ecoleId.set(ecoleId);
    this.roleId.set('');
    this.espaceVariableId.set('');
    this.exclues.set([]);
    this.chargerReferentiels(ecoleId);
  }

  protected changerRole(roleId: string): void {
    this.roleId.set(roleId);
    this.espaceVariableId.set('');
    this.exclues.set([]);
    this.motDePasse.set('');
  }

  protected basculerExclusion(code: Permission): void {
    this.exclues.update((liste) => (liste.includes(code) ? liste.filter((c) => c !== code) : [...liste, code]));
  }

  protected libellePermission(code: string): string {
    return this.permissionsParCode.get(code as Permission) ?? code;
  }

  protected enregistrer(confirmerHorsDomaine = false): void {
    if (this.erreurValidation() || this.enregistrement()) return;
    this.enregistrement.set(true);
    this.erreurServeur.set(null);

    const role = this.roleChoisi();
    const donnees: CreationUtilisateurForm = {
      email: this.email().trim().toLowerCase(),
      nom: this.nom().trim(),
      prenom: this.prenom().trim() || null,
      ecole_id: this.ecoleId(),
      role_id: this.roleId(),
      espace_variable_id: role?.a_espace_variable ? this.espaceVariableId() : null,
      permissions_exclues: this.exclues(),
      confirmer_hors_domaine: confirmerHorsDomaine || undefined,
      mot_de_passe: this.motDePasse() || undefined,
    };

    this.api.creer(donnees).subscribe({
      next: (utilisateur) => this.dialogRef.close(utilisateur),
      error: async (err: unknown) => {
        this.enregistrement.set(false);
        if (codeErreurApi(err) === CODE_HORS_DOMAINE && !confirmerHorsDomaine) {
          const confirme = await this.confirmation.ask({
            title: 'Adresse hors du domaine de l’école',
            message: `${messageApi(err)} Ce compte pourra se connecter avec Google sans contrôle du domaine. Confirmer la création ?`,
            confirmLabel: 'Confirmer la création',
            cancelLabel: 'Revenir au formulaire',
          });
          if (confirme) this.enregistrer(true);
          return;
        }
        this.erreurServeur.set(messageApi(err));
      },
    });
  }

  protected fermer(): void {
    this.dialogRef.close(null);
  }

  private chargerReferentiels(ecoleId: string): void {
    this.chargementReferentiels.set(true);
    forkJoin({
      roles: this.referentiels.rolesAssignables(ecoleId),
      espaces: this.referentiels.espacesDeEcole(ecoleId),
    }).subscribe({
      next: ({ roles, espaces }) => {
        this.roles.set(roles);
        this.espaces.set(espaces);
        this.chargementReferentiels.set(false);
      },
      error: () => this.chargementReferentiels.set(false),
    });
  }
}
