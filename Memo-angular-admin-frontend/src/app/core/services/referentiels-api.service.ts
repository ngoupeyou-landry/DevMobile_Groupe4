import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '@env/environment';
import { EcoleOption, EspaceOption, PermissionCatalogue, Role } from '../models/referentiels';

/**
 * Données de référence partagées par plusieurs écrans (écoles, espaces, permissions, rôles
 * attribuables). Placées dans `core` car une fonctionnalité ne peut pas importer une autre.
 */
@Injectable({
  providedIn: 'root',
})
export class ReferentielsApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  /** Écoles visibles par l'utilisateur connecté. */
  ecoles(): Observable<EcoleOption[]> {
    return this.http.get<EcoleOption[]>(`${this.apiUrl}/ecoles/options`);
  }

  /** Espaces d'une école (100 au plus), triés par nom. */
  espacesDeEcole(ecoleId: string): Observable<EspaceOption[]> {
    const params = new HttpParams().set('ecole_id', ecoleId).set('page', '1').set('limit', '100');
    return this.http
      .get<{ data: EspaceOption[] }>(`${this.apiUrl}/espaces-documentaires`, { params })
      .pipe(map((res) => [...res.data].sort((a, b) => a.nom.localeCompare(b.nom))));
  }

  /** Catalogue des permissions. */
  permissions(): Observable<PermissionCatalogue[]> {
    return this.http.get<PermissionCatalogue[]>(`${this.apiUrl}/roles/permissions`);
  }

  /** Rôles que l'utilisateur connecté peut attribuer dans une école. */
  rolesAssignables(ecoleId: string): Observable<Role[]> {
    const params = new HttpParams().set('ecole_id', ecoleId);
    return this.http.get<Role[]>(`${this.apiUrl}/roles/assignables`, { params });
  }
}
