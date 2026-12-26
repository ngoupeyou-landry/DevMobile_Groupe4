import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { DateFormatPipe } from '@shared/pipes/date-format.pipe';
import { UtilisateursApiService } from '../../services/utilisateurs-api.service';
import {
  EspaceAccessible,
  Utilisateur,
  classeStatutUtilisateur,
  libelleStatutUtilisateur,
} from '../../models/utilisateur';

export type ActionDetailUtilisateur = 'modifier' | 'affectations';

/**
 * Fiche d'un compte : informations, rôles attribués et espaces qu'il peut interroger
 * (accès direct ou hérité des espaces parents).
 */
@Component({
  selector: 'app-utilisateur-detail-modal',
  imports: [DateFormatPipe],
  host: { class: 'ui-modal ui-modal-large' },
  template: `
    <div class="ui-modal-header">
      <div>
        <h2>{{ data.prenom ? data.prenom + ' ' : '' }}{{ data.nom }}</h2>
        <p>{{ data.email }}</p>
      </div>
      <button type="button" class="ui-modal-close" (click)="fermer(null)" aria-label="Fermer">&times;</button>
    </div>

    <div class="ui-modal-body">
      <dl class="ui-dl">
        <dt>Statut</dt>
        <dd><span class="ui-badge" [class]="'ui-badge ' + classeStatut()">{{ libelleStatut() }}</span></dd>
        <dt>École de rattachement</dt>
        <dd>{{ data.ecole.nom }}</dd>
        <dt>Connexion</dt>
        <dd>
          {{ data.connexion_par_mot_de_passe ? 'Email et mot de passe' : 'Compte Google' }}
          @if (data.hors_domaine) {
            <span class="ui-badge ui-badge-warning">Hors domaine (confirmé)</span>
          }
        </dd>
        <dt>Dernière connexion</dt>
        <dd>{{ data.derniere_connexion_a ? (data.derniere_connexion_a | dateFormat) : 'Jamais' }}</dd>
        <dt>Créé le</dt>
        <dd>{{ data.cree_a | dateFormat }}</dd>
      </dl>

      <p class="ui-section-title">Rôles attribués</p>
      @if (data.roles.length === 0) {
        <p class="ui-muted">Aucun rôle : ce compte n’a accès à aucun document.</p>
      } @else {
        <div>
          @for (role of data.roles; track role.attribution_id) {
            <span class="ui-chip">{{ role.nom }}{{ role.statut === 'suspendue' ? ' (suspendu)' : '' }}</span>
          }
        </div>
      }

      <p class="ui-section-title">Espaces interrogeables</p>
      @if (chargement()) {
        <div class="ui-spinner" aria-label="Chargement"></div>
      } @else if (espaces().length === 0) {
        <p class="ui-muted">Aucun espace : la personne ne peut interroger aucun document.</p>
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
              @for (espace of espaces(); track espace.id) {
                <tr>
                  <td>{{ espace.nom }}</td>
                  <td>{{ espace.ecole_nom }}</td>
                  <td>
                    @if (espace.origine === 'directe') {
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
    </div>

    <div class="ui-modal-footer">
      <button type="button" class="ui-btn ui-btn-secondary" (click)="fermer('affectations')">Gérer ses rôles</button>
      <button type="button" class="ui-btn ui-btn-primary" (click)="fermer('modifier')">Modifier</button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UtilisateurDetailModalComponent implements OnInit {
  protected readonly data = inject<Utilisateur>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<ActionDetailUtilisateur | null>>(DialogRef);
  private readonly api = inject(UtilisateursApiService);

  protected readonly espaces = signal<EspaceAccessible[]>([]);
  protected readonly chargement = signal(true);

  ngOnInit(): void {
    this.api.espacesAccessibles(this.data.id).subscribe({
      next: (espaces) => {
        this.espaces.set(espaces);
        this.chargement.set(false);
      },
      error: () => this.chargement.set(false),
    });
  }

  protected libelleStatut(): string {
    return libelleStatutUtilisateur(this.data.statut);
  }

  protected classeStatut(): string {
    return classeStatutUtilisateur(this.data.statut);
  }

  protected fermer(action: ActionDetailUtilisateur | null): void {
    this.dialogRef.close(action);
  }
}
