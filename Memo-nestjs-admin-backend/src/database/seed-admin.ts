import * as dotenv from 'dotenv';
dotenv.config();

import * as bcrypt from 'bcrypt';
import { AppDataSource } from './data-source';
import { Ecole } from '../modules/ecoles/entities/ecole.entity';
import { UtilisateurRef } from '../modules/ecoles/entities/utilisateur-ref.entity';
import { Utilisateur, StatutUtilisateur } from '../modules/utilisateurs/entities/utilisateur.entity';
import { EcoleRef } from '../modules/utilisateurs/entities/ecole-ref.entity';

/** Identifiants fixes créés par la migration 1710000000004 (rôle et entrée Administrateur plateforme). */
const ROLE_ADMIN_PLATEFORME_ID = 'a0000000-0000-4000-8000-000000000001';
const ENTREE_ADMIN_PLATEFORME_ID = 'b0000000-0000-4000-8000-000000000001';

/**
 * Amorçage du premier compte (document d'interaction, 7.1) :
 *   1. le catalogue des permissions et les rôles système existent (migrations) ;
 *   2. le premier compte est créé au statut « actif », avec un mot de passe ;
 *   3. il reçoit l'attribution du rôle Administrateur plateforme (étape faite en dernier).
 * Le script est idempotent : le relancer ne crée aucun doublon.
 */
async function seedAdmin() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!email) {
    console.error('Erreur: la variable d’environnement SEED_ADMIN_EMAIL est requise.');
    process.exit(1);
  }

  if (!password || password.length < 12) {
    console.error('Erreur: SEED_ADMIN_PASSWORD doit contenir au moins 12 caractères.');
    process.exit(1);
  }

  try {
    await AppDataSource.initialize();
    console.log('Connexion à la base de données établie pour l’amorçage.');

    const roleSysteme = await AppDataSource.query(
      `SELECT to_regclass('roles.roles') IS NOT NULL AS existe`,
    );
    if (!roleSysteme[0]?.existe) {
      throw new Error('Le schéma « roles » est absent : exécutez d’abord « npm run migration:run ».');
    }

    const ecoleRepo = AppDataSource.getRepository(Ecole);
    const ecoleRefRepo = AppDataSource.getRepository(EcoleRef);
    const userRepo = AppDataSource.getRepository(Utilisateur);
    const userRefRepo = AppDataSource.getRepository(UtilisateurRef);

    let ecole = await ecoleRepo.findOne({ where: {} });
    if (!ecole) {
      console.log('Création d’une école plateforme par défaut dans le schéma ecoles...');
      ecole = ecoleRepo.create({
        nom: 'École Plateforme',
        domaine_google: 'plateforme.memo.local',
      });
      ecole = await ecoleRepo.save(ecole);
    }

    // Synchronisation du représentant local dans le schéma utilisateurs
    let ecoleRef = await ecoleRefRepo.findOne({ where: { id: ecole.id } });
    if (!ecoleRef) {
      console.log('Création du représentant local de l’école dans le schéma utilisateurs...');
      ecoleRef = ecoleRefRepo.create({
        id: ecole.id,
        nom: ecole.nom,
        domaine_google: ecole.domaine_google,
        statut: ecole.statut,
      });
      await ecoleRefRepo.save(ecoleRef);
    }

    let admin = await userRepo.findOne({ where: { email } });
    if (admin) {
      console.log(`L’administrateur avec l’email ${email} existe déjà.`);
    } else {
      const rounds = Number(process.env.BCRYPT_ROUNDS) || 12;
      const motDePasseHash = await bcrypt.hash(password, rounds);

      admin = await userRepo.save(
        userRepo.create({
          email,
          nom: 'Administrateur',
          prenom: 'Plateforme',
          statut: StatutUtilisateur.ACTIF,
          mot_de_passe_hash: motDePasseHash,
          ecole_id: ecole.id,
        }),
      );
      console.log(`Administrateur ${email} créé.`);
    }

    // Synchronisation du représentant local dans le schéma ecoles
    await userRefRepo.save({ id: admin.id, ecole_id: admin.ecole_id });

    await assurerAttributionAdminPlateforme(admin.id);

    console.log(`Administrateur ${email} initialisé avec succès.`);
    await AppDataSource.destroy();
    process.exit(0);
  } catch (err: any) {
    console.error('Erreur lors de l’amorçage de l’administrateur:', err?.message);
    if (AppDataSource.isInitialized) {
      await AppDataSource.destroy();
    }
    process.exit(1);
  }
}

/**
 * Attribue le rôle Administrateur plateforme au compte, avec une affectation par permission
 * du rôle (sans espace : portée plateforme). Ne fait rien si l'attribution existe déjà.
 */
async function assurerAttributionAdminPlateforme(utilisateurId: string): Promise<void> {
  const existantes = await AppDataSource.query(
    `SELECT id FROM affectations.attributions
     WHERE utilisateur_id = $1 AND role_code_systeme = 'admin_plateforme' AND statut IN ('active', 'suspendue')`,
    [utilisateurId],
  );
  if (existantes.length > 0) {
    console.log('Le rôle Administrateur plateforme est déjà attribué à ce compte.');
    return;
  }

  await AppDataSource.transaction(async (manager) => {
    const [attribution] = await manager.query(
      `INSERT INTO affectations.attributions
         (utilisateur_id, role_id, role_code_systeme, role_nom, ecole_id, statut)
       SELECT $1, r.id, r.code_systeme, r.nom, NULL, 'active'
       FROM roles.roles r WHERE r.id = $2
       RETURNING id`,
      [utilisateurId, ROLE_ADMIN_PLATEFORME_ID],
    );
    if (!attribution) {
      throw new Error('Rôle système Administrateur plateforme introuvable : vérifiez les migrations.');
    }
    await manager.query(
      `INSERT INTO affectations.affectations
         (attribution_id, utilisateur_id, espace_id, ecole_id, permission_code, role_source_id, statut)
       SELECT $1, $2, NULL, NULL, p.permission_code, $3, 'active'
       FROM roles.role_entree_permissions p WHERE p.entree_id = $4`,
      [attribution.id, utilisateurId, ROLE_ADMIN_PLATEFORME_ID, ENTREE_ADMIN_PLATEFORME_ID],
    );
  });
  console.log('Rôle Administrateur plateforme attribué.');
}

void seedAdmin();
