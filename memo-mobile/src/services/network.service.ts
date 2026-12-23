// Service réseau : savoir si l'appareil est connecté à Internet
import * as Network from 'expo-network';

export const networkService = {
  async isOnline(): Promise<boolean> {
    try {
      const state = await Network.getNetworkStateAsync();
      return !!state.isConnected && state.isInternetReachable !== false;
    } catch {
      return true;
    }
  }
};

// Hook utilisé par les vues pour afficher le bandeau « hors ligne »
export function useOnline(): boolean {
  const state = Network.useNetworkState();
  if (state.isConnected === undefined) return true;
  return !!state.isConnected && state.isInternetReachable !== false;
}
