/**
 * Structure générique paginée.
 * Hypothèse à confirmer avec le PaginationDto du backend.
 */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** Réponse paginée renvoyée par le backend (écoles, espaces, rôles, utilisateurs). */
export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
