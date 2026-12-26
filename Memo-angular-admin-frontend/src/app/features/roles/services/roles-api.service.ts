import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { PaginatedResponse } from '@shared/models/page';
import {
  CreationRoleForm,
  ModificationRoleForm,
  Role,
  RolesFiltres,
  StatutRole,
} from '../models/role';

@Injectable({
  providedIn: 'root',
})
export class RolesApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/roles`;

  lister(filtres: RolesFiltres): Observable<PaginatedResponse<Role>> {
    let params = new HttpParams().set('page', filtres.page).set('limit', filtres.limit);
    if (filtres.recherche?.trim()) params = params.set('recherche', filtres.recherche.trim());
    if (filtres.ecole_id) params = params.set('ecole_id', filtres.ecole_id);
    if (filtres.statut) params = params.set('statut', filtres.statut);
    return this.http.get<PaginatedResponse<Role>>(this.baseUrl, { params });
  }

  creer(data: CreationRoleForm): Observable<Role> {
    return this.http.post<Role>(this.baseUrl, data);
  }

  modifier(id: string, data: ModificationRoleForm): Observable<Role> {
    return this.http.put<Role>(`${this.baseUrl}/${id}`, data);
  }

  changerStatut(id: string, statut: StatutRole): Observable<Role> {
    return this.http.patch<Role>(`${this.baseUrl}/${id}/statut`, { statut });
  }

  supprimer(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }
}
