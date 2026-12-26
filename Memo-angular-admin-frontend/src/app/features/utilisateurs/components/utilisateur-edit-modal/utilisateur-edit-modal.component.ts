import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { UtilisateursApiService } from '../../services/utilisateurs-api.service';
import { Utilisateur } from '../../models/utilisateur';

/**
 * Modification d'un compte : seuls le nom et le prénom changent. L'email est lié au compte
 * Google et l'école de rattachement ne change jamais.
 */
@Component({
  selector: 'app-utilisateur-edit-modal',
  imports: [FormsModule],
  host: { class: 'ui-modal' },
  template: `
    <div class="ui-modal-header">
      <div>
        <h2 id="titre-edition">Modifier le compte</h2>
        <p>{{ data.email }} — {{ data.ecole.nom }}</p>
      </div>
      <button type="button" class="ui-modal-close" (click)="fermer()" aria-label="Fermer">&times;</button>
    </div>
    <form class="ui-modal-body" (ngSubmit)="enregistrer()" aria-labelledby="titre-edition">
      <div class="ui-grid-2">
        <div class="ui-field">
          <label class="ui-label" for="e-nom">Nom <span class="ui-required">*</span></label>
          <input id="e-nom" name="nom" class="ui-input" [ngModel]="nom()" (ngModelChange)="nom.set($event)" required />
        </div>
        <div class="ui-field">
          <label class="ui-label" for="e-prenom">Prénom</label>
          <input id="e-prenom" name="prenom" class="ui-input" [ngModel]="prenom()" (ngModelChange)="prenom.set($event)" />
        </div>
      </div>
      <p class="ui-help">L’adresse email et l’école de rattachement ne sont pas modifiables.</p>
      <div class="ui-modal-footer pied">
        <button type="button" class="ui-btn ui-btn-secondary" (click)="fermer()">Annuler</button>
        <button type="submit" class="ui-btn ui-btn-primary" [disabled]="!valide() || enregistrement()">
          {{ enregistrement() ? 'Enregistrement…' : 'Enregistrer' }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .pied {
      padding: 1rem 0 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UtilisateurEditModalComponent {
  protected readonly data = inject<Utilisateur>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<Utilisateur | null>>(DialogRef);
  private readonly api = inject(UtilisateursApiService);

  protected readonly nom = signal(this.data.nom);
  protected readonly prenom = signal(this.data.prenom ?? '');
  protected readonly enregistrement = signal(false);
  protected readonly valide = computed(() => this.nom().trim().length > 0);

  protected enregistrer(): void {
    if (!this.valide() || this.enregistrement()) return;
    this.enregistrement.set(true);
    this.api.modifier(this.data.id, { nom: this.nom().trim(), prenom: this.prenom().trim() || null }).subscribe({
      next: (u) => this.dialogRef.close(u),
      error: () => this.enregistrement.set(false),
    });
  }

  protected fermer(): void {
    this.dialogRef.close(null);
  }
}
