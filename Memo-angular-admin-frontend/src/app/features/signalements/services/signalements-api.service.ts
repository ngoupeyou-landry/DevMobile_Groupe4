import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { PaginatedResponse } from '@shared/models/page';
import {
  SignalementDetail,
  SignalementResume,
  SignalementsFiltres,
  SignalementsStatistiques,
  StatutSignalement,
} from '../models/signalement';

@Injectable({
  providedIn: 'root',
})
export class SignalementsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/signalements`;

  lister(filtres: SignalementsFiltres): Observable<PaginatedResponse<SignalementResume>> {
    let params = new HttpParams().set('page', filtres.page).set('limit', filtres.limit);
    if (filtres.statut) params = params.set('statut', filtres.statut);
    if (filtres.motif) params = params.set('motif', filtres.motif);
    if (filtres.ecole_id) params = params.set('ecole_id', filtres.ecole_id);
    if (filtres.recherche?.trim()) params = params.set('recherche', filtres.recherche.trim());
    return this.http.get<PaginatedResponse<SignalementResume>>(this.baseUrl, { params });
  }

  statistiques(): Observable<SignalementsStatistiques> {
    return this.http.get<SignalementsStatistiques>(`${this.baseUrl}/statistiques`);
  }

  trouver(id: string): Observable<SignalementDetail> {
    return this.http.get<SignalementDetail>(`${this.baseUrl}/${id}`);
  }

  traiter(id: string, statut: StatutSignalement, note?: string): Observable<SignalementDetail> {
    return this.http.patch<SignalementDetail>(`${this.baseUrl}/${id}`, { statut, ...(note !== undefined ? { note } : {}) });
  }

  /** Lien signé (5 min) vers la version citée, pour vérifier la source. Droits revérifiés par l'API. */
  urlSource(documentId: string, versionId: string): Observable<{ url: string }> {
    return this.http.get<{ url: string }>(`${environment.apiUrl}/documents/${documentId}/versions/${versionId}/url`);
  }
}
