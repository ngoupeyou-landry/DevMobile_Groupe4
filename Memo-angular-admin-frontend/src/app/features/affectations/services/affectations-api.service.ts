import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { sansToastErreur } from '@core/http/http-context';
import { PaginatedResponse } from '@shared/models/page';
import {
  Attribution,
  CreationAttributionForm,
  EspaceAccessible,
  PersonneResume,
} from '../models/affectation';

@Injectable({
  providedIn: 'root',
})
export class AffectationsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/affectations`;

  attributions(utilisateurId: string, inclureRevoquees = false): Observable<Attribution[]> {
    const params = new HttpParams().set('inclure_revoquees', inclureRevoquees);
    return this.http.get<Attribution[]>(`${this.baseUrl}/utilisateurs/${utilisateurId}`, { params });
  }

  espacesAccessibles(utilisateurId: string): Observable<EspaceAccessible[]> {
    return this.http.get<EspaceAccessible[]>(`${this.baseUrl}/utilisateurs/${utilisateurId}/espaces-accessibles`);
  }

  attribuer(data: CreationAttributionForm): Observable<Attribution> {
    return this.http.post<Attribution>(`${this.baseUrl}/attributions`, data);
  }

  revoquer(attributionId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/attributions/${attributionId}`);
  }

  /** Comptes des écoles gérées, pour choisir une personne. */
  rechercherPersonnes(recherche: string): Observable<PaginatedResponse<PersonneResume>> {
    let params = new HttpParams().set('page', 1).set('limit', 20);
    if (recherche.trim()) params = params.set('recherche', recherche.trim());
    return this.http.get<PaginatedResponse<PersonneResume>>(`${environment.apiUrl}/utilisateurs`, { params });
  }

  personne(id: string): Observable<PersonneResume> {
    return this.http.get<PersonneResume>(`${environment.apiUrl}/utilisateurs/${id}`, { context: sansToastErreur() });
  }

  /** Compte d'une autre école, retrouvé par son adresse complète (README Écoles, 9.2). */
  rechercherParEmail(email: string): Observable<PersonneResume> {
    const params = new HttpParams().set('email', email.trim());
    return this.http.get<PersonneResume>(`${environment.apiUrl}/utilisateurs/recherche-email`, {
      params,
      context: sansToastErreur(),
    });
  }
}
