import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { ToastService } from '@shared/ui/toast/toast.service';
import { DateFormatPipe } from '@shared/pipes/date-format.pipe';
import { SignalementsApiService } from '../../services/signalements-api.service';
import {
  EtatSource,
  LIBELLES_ETAT_SOURCE,
  LIBELLES_MOTIF,
  LIBELLES_STATUT,
  SignalementDetail,
  SourceSignalement,
  StatutSignalement,
  classeStatut,
  nomPersonne,
} from '../../models/signalement';

export interface SignalementDetailModalData {
  id: string;
  ecoleNom: string | null;
}

/** Vrai si le signalement a été modifié (la liste doit être rechargée). */
export type ResultatDetailSignalement = boolean;

/**
 * Détail d'un signalement : la question, la réponse donnée, les sources que l'IA a lues (avec la
 * version utilisée et l'état ACTUEL du document), puis le traitement par l'administrateur.
 */
@Component({
  selector: 'app-signalement-detail-modal',
  imports: [FormsModule, DateFormatPipe],
  host: { class: 'ui-modal ui-modal-large' },
  template: `
    <div class="ui-modal-header">
      <div>
        <h2>Signalement — {{ detail() ? libelleMotif(detail()!.motif) : '…' }}</h2>
        @if (detail(); as d) {
          <p>
            Par {{ nom(d.auteur) }} le {{ d.cree_a | dateFormat }}
            @if (data.ecoleNom) {
              — {{ data.ecoleNom }}
            }
          </p>
        }
      </div>
      <button type="button" class="ui-modal-close" (click)="fermer()" aria-label="Fermer">&times;</button>
    </div>

    <div class="ui-modal-body">
      @if (!detail()) {
        <div class="ui-spinner" aria-label="Chargement"></div>
      } @else {
        @let d = detail()!;
        <div class="etat">
          <span [class]="'ui-badge ' + classe(d.statut)">{{ libelleStatut(d.statut) }}</span>
          <span class="ui-badge ui-badge-neutral">{{ libelleMotif(d.motif) }}</span>
          <span class="ui-muted">Réponse du {{ d.repondu_a | dateFormat }}{{ d.modele ? ' — ' + d.modele : '' }}</span>
        </div>

        @if (d.commentaire) {
          <h3 class="ui-section-title">Commentaire de la personne</h3>
          <blockquote class="citation-utilisateur">{{ d.commentaire }}</blockquote>
        }

        <h3 class="ui-section-title">Question</h3>
        <p class="texte">{{ d.question_complete }}</p>
        @if (d.question_recherche) {
          <p class="ui-muted">Comprise comme : « {{ d.question_recherche }} »</p>
        }

        <h3 class="ui-section-title">Réponse donnée</h3>
        @if (d.reponse) {
          <p class="texte reponse">{{ d.reponse }}</p>
        } @else {
          <p class="ui-muted">Aucun texte de réponse.</p>
        }

        <h3 class="ui-section-title">Sources lues par l’IA ({{ d.sources.length }})</h3>
        @if (d.sources.length === 0) {
          <p class="ui-muted">Aucune source : la réponse indiquait que l’information n’a pas été trouvée.</p>
        }
        <ul class="sources">
          @for (s of d.sources; track s.passage_id) {
            <li class="ui-card source" [class.non-citee]="!s.citee">
              <div class="source-entete">
                <strong>[{{ s.numero }}] {{ s.titre_document }}</strong>
                <span class="ui-muted">
                  {{ s.numero_version ? 'v' + s.numero_version : '' }}{{ s.page ? ' — page ' + s.page : '' }}
                </span>
                <span [class]="'ui-badge ' + (s.citee ? 'ui-badge-info' : 'ui-badge-neutral')">
                  {{ s.citee ? 'Citée' : 'Lue, non citée' }}
                </span>
                <span [class]="'ui-badge ' + classeEtat(s.etat_actuel)">{{ libelleEtat(s.etat_actuel) }}</span>
                @if (s.etat_actuel === 'disponible') {
                  <button type="button" class="ui-btn ui-btn-ghost ui-btn-sm" (click)="ouvrirSource(s)" [disabled]="occupe()">
                    Ouvrir
                  </button>
                }
              </div>
              <p class="extrait">{{ s.extrait }}</p>
            </li>
          }
        </ul>

        <h3 class="ui-section-title">Traitement</h3>
        @if (d.traite_par) {
          <p class="ui-muted">
            {{ libelleStatut(d.statut) }} par {{ nom(d.traite_par) }} le {{ d.traite_a | dateFormat }}
          </p>
        }
        <form class="ui-grid-2" (ngSubmit)="enregistrer()">
          <div class="ui-field">
            <label class="ui-label" for="s-statut">Statut</label>
            <select id="s-statut" name="statut" class="ui-select" [ngModel]="statut()" (ngModelChange)="statut.set($event)">
              @for (option of statuts; track option) {
                <option [value]="option">{{ libelleStatut(option) }}</option>
              }
            </select>
          </div>
          <div class="ui-field ui-span-2">
            <label class="ui-label" for="s-note">Note interne</label>
            <textarea
              id="s-note"
              name="note"
              class="ui-textarea"
              rows="3"
              maxlength="2000"
              placeholder="Ce qui a été fait : nouvelle version déposée, document dépublié, réponse jugée correcte…"
              [ngModel]="note()"
              (ngModelChange)="note.set($event)"
            ></textarea>
            <span class="ui-help">Visible des administrateurs uniquement. Chaque changement est tracé dans l’audit.</span>
          </div>
        </form>
      }
    </div>

    <div class="ui-modal-footer">
      <button type="button" class="ui-btn ui-btn-secondary" (click)="fermer()">Fermer</button>
      <button type="button" class="ui-btn ui-btn-primary" (click)="enregistrer()" [disabled]="!detail() || occupe()">
        Enregistrer
      </button>
    </div>
  `,
  styles: `
    .etat {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.5rem;
    }

    .texte {
      white-space: pre-wrap;
      margin: 0 0 0.5rem;
    }

    .reponse {
      padding: 0.75rem 1rem;
      border-radius: var(--radius-sm);
      background: var(--color-surface-hover);
    }

    .citation-utilisateur {
      margin: 0;
      padding: 0.5rem 1rem;
      border-left: 3px solid var(--color-primary);
      white-space: pre-wrap;
    }

    .sources {
      list-style: none;
      padding: 0;
      margin: 0;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }

    .source {
      padding: 0.75rem 1rem;
    }

    .source.non-citee {
      opacity: 0.8;
    }

    .source-entete {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem;
    }

    .extrait {
      margin: 0.5rem 0 0;
      font-size: 0.875rem;
      white-space: pre-wrap;
      max-height: 9rem;
      overflow-y: auto;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SignalementDetailModalComponent implements OnInit {
  protected readonly data = inject<SignalementDetailModalData>(DIALOG_DATA);
  private readonly dialogRef = inject<DialogRef<ResultatDetailSignalement>>(DialogRef);
  private readonly api = inject(SignalementsApiService);
  private readonly toast = inject(ToastService);

  protected readonly statuts: StatutSignalement[] = ['nouveau', 'en_cours', 'traite', 'rejete'];
  protected readonly detail = signal<SignalementDetail | null>(null);
  protected readonly statut = signal<StatutSignalement>('nouveau');
  protected readonly note = signal('');
  protected readonly occupe = signal(false);
  private modifie = false;

  ngOnInit(): void {
    this.api.trouver(this.data.id).subscribe({
      next: (d) => this.afficher(d),
      error: () => this.dialogRef.close(false),
    });
  }

  protected enregistrer(): void {
    const d = this.detail();
    if (!d || this.occupe()) return;
    const note = this.note().trim();
    const noteChangee = note !== (d.note_traitement ?? '');
    if (this.statut() === d.statut && !noteChangee) {
      this.toast.info('Aucun changement à enregistrer.');
      return;
    }
    this.occupe.set(true);
    this.api.traiter(d.id, this.statut(), noteChangee ? note : undefined).subscribe({
      next: (misAJour) => {
        this.occupe.set(false);
        this.modifie = true;
        this.afficher(misAJour);
        this.toast.success('Signalement mis à jour.');
      },
      error: () => this.occupe.set(false),
    });
  }

  protected ouvrirSource(source: SourceSignalement): void {
    this.occupe.set(true);
    this.api.urlSource(source.document_id, source.version_id).subscribe({
      next: ({ url }) => {
        this.occupe.set(false);
        window.open(source.page ? `${url}#page=${source.page}` : url, '_blank', 'noopener');
      },
      error: () => this.occupe.set(false),
    });
  }

  protected fermer(): void {
    this.dialogRef.close(this.modifie);
  }

  protected libelleMotif(motif: SignalementDetail['motif']): string {
    return LIBELLES_MOTIF[motif] ?? motif;
  }

  protected libelleStatut(statut: StatutSignalement): string {
    return LIBELLES_STATUT[statut] ?? statut;
  }

  protected classe(statut: StatutSignalement): string {
    return classeStatut(statut);
  }

  protected libelleEtat(etat: EtatSource): string {
    return LIBELLES_ETAT_SOURCE[etat] ?? etat;
  }

  protected classeEtat(etat: EtatSource): string {
    return etat === 'disponible' ? 'ui-badge-success' : 'ui-badge-danger';
  }

  protected nom(p: SignalementDetail['auteur'] | null): string {
    return nomPersonne(p);
  }

  private afficher(d: SignalementDetail): void {
    this.detail.set(d);
    this.statut.set(d.statut);
    this.note.set(d.note_traitement ?? '');
  }
}
