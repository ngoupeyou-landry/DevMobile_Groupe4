// Synchronisation des données :
// en ligne  -> récupérer les données du serveur puis les sauvegarder en base locale
// hors ligne -> afficher les données provenant de la base locale
import { useCallback, useEffect, useState } from 'react';
import { apiService } from './api.service';
import { dbService, type TableName } from './db.service';
import { networkService } from './network.service';
import * as mock from './mock.data';

const SOURCES: Record<Exclude<TableName, 'queue'>, () => Promise<{ id: number }[]>> = {
  documents: apiService.getDocuments,
  conversations: apiService.getConversations,
  notifications: apiService.getNotifications,
  saved: apiService.getSaved,
  espaces: apiService.getEspaces
};

async function loadFromServer<T>(table: Exclude<TableName, 'queue'>): Promise<T[]> {
  const data = await SOURCES[table]();
  await dbService.clear(table);
  await dbService.saveAll(table, data);
  return data as T[];
}

async function loadFromStorage<T>(table: TableName): Promise<T[]> {
  return dbService.retrieveData<T>(table);
}

export const syncService = {
  // Appelée juste après la connexion de l'utilisateur
  async syncAll() {
    if (!(await networkService.isOnline())) {
      console.log('Offline');
      return;
    }
    console.log('Online');
    for (const table of Object.keys(SOURCES) as Exclude<TableName, 'queue'>[]) {
      try {
        await loadFromServer(table);
      } catch (e) {
        console.log('Synchronisation impossible pour', table, e);
      }
    }
    const queue = await loadFromStorage<{ id: number }>('queue');
    if (queue.length === 0) await dbService.saveAll('queue', mock.QUEUE);
  },

  async load<T>(table: TableName): Promise<T[]> {
    if (table === 'queue' || !(await networkService.isOnline())) return loadFromStorage<T>(table);
    try {
      return await loadFromServer<T>(table);
    } catch {
      return loadFromStorage<T>(table);
    }
  }
};

// Hook utilisé par les vues pour charger une liste
export function useCollection<T>(table: TableName, initial: T[] = []) {
  const [items, setItems] = useState<T[]>(initial);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    const data = await syncService.load<T>(table);
    if (data.length > 0) setItems(data);
    setLoading(false);
  }, [table]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { items, setItems, loading, reload };
}
