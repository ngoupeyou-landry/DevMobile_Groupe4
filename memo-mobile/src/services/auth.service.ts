// Service d'authentification (connexion Google).
// La vraie connexion Google sera branchée avec le backend.
import { setToken } from './api.service';
import { USER } from './mock.data';
import type { User } from '@/models';

let currentUser: User | null = null;

export const authService = {
  async signInWithGoogle(): Promise<User> {
    await new Promise((r) => setTimeout(r, 400));
    currentUser = USER;
    setToken('demo-token');
    return USER;
  },

  getUser(): User {
    return currentUser ?? USER;
  },

  async signOut() {
    currentUser = null;
    setToken(null);
  }
};
