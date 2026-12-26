import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { PaginatedResponse } from '@shared/models/page';
import { AuditFiltres, EntreeAudit, VerificationAudit } from '../models/audit';

@Injectable({
  providedIn: 'root',
})
export class AuditApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/audit`;

  lister(filtres: AuditFiltres): Observable<PaginatedResponse<EntreeAudit>> {
    let params = new HttpParams().set('page', filtres.page).set('limit', filtres.limit);
    if (filtres.categorie) params = params.set('categorie', filtres.categorie);
    if (filtres.resultat) params = params.set('resultat', filtres.resultat);
    if (filtres.ecole_id) params = params.set('ecole_id', filtres.ecole_id);
    if (filtres.recherche?.trim()) params = params.set('recherche', filtres.recherche.trim());
    if (filtres.date_min) params = params.set('date_min', filtres.date_min);
    if (filtres.date_max) params = params.set('date_max', filtres.date_max);
    return this.http.get<PaginatedResponse<EntreeAudit>>(this.baseUrl, { params });
  }

  /** Recalcule la chaîne d'empreintes (administrateur de plateforme). */
  verifier(): Observable<VerificationAudit> {
    return this.http.get<VerificationAudit>(`${this.baseUrl}/verification`);
  }
}
