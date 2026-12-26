import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { sansToastErreur } from '@core/http/http-context';
import { PaginatedResponse } from '@shared/models/page';
import {
  CreationUtilisateurForm,
  EspaceAccessible,
  ModificationUtilisateurForm,
  StatutUtilisateur,
  Utilisateur,
  UtilisateursFiltres,
  UtilisateursStatistiques,
} from '../models/utilisateur';

@Injectable({
  providedIn: 'root',
})
export class UtilisateursApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/utilisateurs`;

  lister(filtres: UtilisateursFiltres): Observable<PaginatedResponse<Utilisateur>> {
    let params = new HttpParams().set('page', filtres.page).set('limit', filtres.limit);
    if (filtres.recherche?.trim()) params = params.set('recherche', filtres.recherche.trim());
    if (filtres.ecole_id) params = params.set('ecole_id', filtres.ecole_id);
    if (filtres.statut) params = params.set('statut', filtres.statut);
    return this.http.get<PaginatedResponse<Utilisateur>>(this.baseUrl, { params });
  }

  statistiques(): Observable<UtilisateursStatistiques> {
    return this.http.get<UtilisateursStatistiques>(`${this.baseUrl}/statistiques`);
  }

  trouver(id: string): Observable<Utilisateur> {
    return this.http.get<Utilisateur>(`${this.baseUrl}/${id}`);
  }

  /**
   * Création d'un compte. Les erreurs sont traitées par le formulaire (notamment la
   * confirmation « hors domaine ») : pas de toast automatique.
   */
  creer(data: CreationUtilisateurForm): Observable<Utilisateur> {
    return this.http.post<Utilisateur>(this.baseUrl, data, { context: sansToastErreur() });
  }

  modifier(id: string, data: ModificationUtilisateurForm): Observable<Utilisateur> {
    return this.http.put<Utilisateur>(`${this.baseUrl}/${id}`, data);
  }

  changerStatut(id: string, statut: Exclude<StatutUtilisateur, 'invite'>): Observable<Utilisateur> {
    return this.http.patch<Utilisateur>(`${this.baseUrl}/${id}/statut`, { statut });
  }

  supprimer(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  espacesAccessibles(id: string): Observable<EspaceAccessible[]> {
    return this.http.get<EspaceAccessible[]>(`${environment.apiUrl}/affectations/utilisateurs/${id}/espaces-accessibles`);
  }
}
