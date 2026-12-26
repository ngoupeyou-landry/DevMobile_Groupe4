import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@env/environment';
import { PaginatedResponse } from '@shared/models/page';
import {
  DepotDocument,
  DocumentItem,
  DocumentsFiltres,
  DocumentsStatistiques,
  MetadonneesDocument,
  StatutPublication,
} from '../models/document';

@Injectable({
  providedIn: 'root',
})
export class DocumentsApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiUrl}/documents`;

  lister(filtres: DocumentsFiltres): Observable<PaginatedResponse<DocumentItem>> {
    let params = new HttpParams().set('page', filtres.page).set('limit', filtres.limit);
    if (filtres.recherche?.trim()) params = params.set('recherche', filtres.recherche.trim());
    if (filtres.ecole_id) params = params.set('ecole_id', filtres.ecole_id);
    if (filtres.espace_id) params = params.set('espace_id', filtres.espace_id);
    if (filtres.etat) params = params.set('etat', filtres.etat);
    if (filtres.statut_publication) params = params.set('statut_publication', filtres.statut_publication);
    return this.http.get<PaginatedResponse<DocumentItem>>(this.baseUrl, { params });
  }

  statistiques(): Observable<DocumentsStatistiques> {
    return this.http.get<DocumentsStatistiques>(`${this.baseUrl}/statistiques`);
  }

  trouver(id: string): Observable<DocumentItem> {
    return this.http.get<DocumentItem>(`${this.baseUrl}/${id}`);
  }

  /** Dépôt avec suivi de la progression de l'envoi. */
  deposer(fichier: File, donnees: DepotDocument): Observable<HttpEvent<DocumentItem>> {
    const formulaire = new FormData();
    formulaire.append('fichier', fichier, fichier.name);
    formulaire.append('espace_id', donnees.espace_id);
    this.ajouterMetadonnees(formulaire, donnees);
    if (donnees.statut_publication) formulaire.append('statut_publication', donnees.statut_publication);
    return this.http.post<DocumentItem>(this.baseUrl, formulaire, { reportProgress: true, observe: 'events' });
  }

  ajouterVersion(id: string, fichier: File, commentaire?: string): Observable<HttpEvent<DocumentItem>> {
    const formulaire = new FormData();
    formulaire.append('fichier', fichier, fichier.name);
    if (commentaire?.trim()) formulaire.append('commentaire', commentaire.trim());
    return this.http.post<DocumentItem>(`${this.baseUrl}/${id}/versions`, formulaire, {
      reportProgress: true,
      observe: 'events',
    });
  }

  modifier(id: string, donnees: MetadonneesDocument): Observable<DocumentItem> {
    return this.http.put<DocumentItem>(`${this.baseUrl}/${id}`, donnees);
  }

  changerPublication(id: string, statut: StatutPublication): Observable<DocumentItem> {
    return this.http.patch<DocumentItem>(`${this.baseUrl}/${id}/publication`, { statut_publication: statut });
  }

  deplacer(id: string, espaceId: string): Observable<DocumentItem> {
    return this.http.patch<DocumentItem>(`${this.baseUrl}/${id}/deplacer`, { espace_id: espaceId });
  }

  reessayer(id: string): Observable<DocumentItem> {
    return this.http.post<DocumentItem>(`${this.baseUrl}/${id}/reessayer`, {});
  }

  supprimer(id: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/${id}`);
  }

  urlVersion(id: string, versionId: string): Observable<{ url: string; expire_dans: number; nom_fichier: string }> {
    return this.http.get<{ url: string; expire_dans: number; nom_fichier: string }>(
      `${this.baseUrl}/${id}/versions/${versionId}/url`,
    );
  }

  private ajouterMetadonnees(formulaire: FormData, donnees: MetadonneesDocument): void {
    if (donnees.titre?.trim()) formulaire.append('titre', donnees.titre.trim());
    if (donnees.description?.trim()) formulaire.append('description', donnees.description.trim());
    if (donnees.auteur?.trim()) formulaire.append('auteur', donnees.auteur.trim());
    if (donnees.date_document) formulaire.append('date_document', donnees.date_document);
    if (donnees.tags && donnees.tags.length > 0) formulaire.append('tags', JSON.stringify(donnees.tags));
  }
}
