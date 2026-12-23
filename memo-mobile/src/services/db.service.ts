// Service de base de données locale (SQLite) : lecture, écriture, suppression.
// Les données sont conservées sur le téléphone pour la consultation hors ligne.
import * as SQLite from 'expo-sqlite';

export type TableName = 'documents' | 'conversations' | 'notifications' | 'saved' | 'queue' | 'espaces';
const TABLES: TableName[] = ['documents', 'conversations', 'notifications', 'saved', 'queue', 'espaces'];

class DbService {
  private db: SQLite.SQLiteDatabase | null = null;
  private memory: Record<string, Record<number, string>> = {};

  // Ouverture de la base « memo.db » et création des tables
  async init() {
    if (this.db) return;
    try {
      this.db = await SQLite.openDatabaseAsync('memo.db');
      await this.createTables();
    } catch (e) {
      // SQLite indisponible (ex. navigateur) : on garde les données en mémoire
      console.log('SQLite indisponible, stockage en mémoire', e);
      this.db = null;
    }
  }

  async createTables() {
    if (!this.db) return;
    for (const table of TABLES) {
      const schema = `CREATE TABLE IF NOT EXISTS ${table}(
        id INTEGER PRIMARY KEY NOT NULL,
        data TEXT NOT NULL
      )`;
      await this.db.execAsync(schema);
    }
  }

  // Lecture de toutes les lignes d'une table
  async retrieveData<T>(table: TableName): Promise<T[]> {
    await this.init();
    if (!this.db) return Object.values(this.memory[table] ?? {}).map((d) => JSON.parse(d) as T);
    const rows = await this.db.getAllAsync<{ id: number; data: string }>(`SELECT * FROM ${table} ORDER BY id`);
    return rows.map((r) => JSON.parse(r.data) as T);
  }

  // Écriture (ajout ou mise à jour) d'un élément
  async save<T extends { id: number }>(table: TableName, item: T) {
    await this.init();
    const data = JSON.stringify(item);
    if (!this.db) {
      this.memory[table] = { ...(this.memory[table] ?? {}), [item.id]: data };
      return;
    }
    await this.db.runAsync(`INSERT OR REPLACE INTO ${table} (id, data) VALUES (?, ?)`, item.id, data);
  }

  async saveAll<T extends { id: number }>(table: TableName, items: T[]) {
    for (const item of items) await this.save(table, item);
  }

  // Suppression d'un élément
  async deleteById(table: TableName, id: number) {
    await this.init();
    if (!this.db) {
      delete this.memory[table]?.[id];
      return;
    }
    await this.db.runAsync(`DELETE FROM ${table} WHERE id = ?`, id);
  }

  async clear(table: TableName) {
    await this.init();
    if (!this.db) {
      this.memory[table] = {};
      return;
    }
    await this.db.runAsync(`DELETE FROM ${table}`);
  }
}

export const dbService = new DbService();
