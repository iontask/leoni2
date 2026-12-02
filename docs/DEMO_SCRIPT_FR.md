# Scénario de Présentation — LEONI QualiTrack (20 à 30 minutes)

> **Statut du livrable :** Prototype de démonstration à persistance locale navigateur (`localStorage` schéma **v10 / 35 collections** + **IndexedDB** pour les pièces binaires). Toutes les identités, dossiers, scores, visas et fichiers CSV utilisés ci-dessous sont **strictement fictifs**.

---

## Préparation avant la session (2 minutes)

1. Démarrer l’application localement sur le port `3000` (`npm run dev` ou `npx tsx server.ts --port 3000`) et ouvrir `http://127.0.0.1:3000`.
2. Vérifier que le dossier `docs/demo/` contient les 3 fichiers générés de façon reproductible via `npx tsx scripts/generate-demo-scenario.ts` :
   - `docs/demo/demo_scenario_snapshot_v10.json` (jeu de démonstration complet v10, sans binaire base64) ;
   - `docs/demo/demo_sap_reconciliation.csv` (2 lignes valides, 1 conflit, 2 erreurs) ;
   - `docs/demo/demo_recruits_import.csv` (3 recrues fictives valides + 1 ligne volontairement invalide).
3. Charger le jeu de démonstration reproductible :
   - Sélectionner le rôle simulé **`ADMIN`** (`Mehdi Bouzidi — L-SYS-001`) dans la barre supérieure.
   - Ouvrir **Audit & Sauvegardes** → section **Restauration de snapshot JSON** → importer `docs/demo/demo_scenario_snapshot_v10.json`.
   - Confirmer : 35 collections restaurées, `0` donnée binaire embarquée dans le JSON.
4. Repères des dossiers fictifs clés chargés (préfixe CIN `ZZ`, aucune donnée réelle) :
   - `FIKRI-DEMO Nadia` (`ZZ100101`) : recrue **en école** (3/5 j, `NON_TRANSMIS` SAP).
   - `HADDAD-DEMO Karim` (`ZZ100202`) : école validée, **exercices pratiques à compléter** (1 validé + 1 brouillon partiel).
   - `RAMI-DEMO Salma` (`ZZ100303`) : école validée, **recommandation incomplète** (0 exercice pratique clôturé).
   - `MANSOUR-DEMO Youssef` (`ZZ100404`) : **prêt pour décision** (`PRETE_POUR_DECISION`, 4 visas accordés).
   - `TAZI-DEMO Meriem` (`ZZ100505`, `SAP-DEMO-5005`) : **qualifiée production** avec **passeport imprimable** (Snapshot v1 + alerte requalification J+90).
   - `BENNIS-DEMO Rachid` (`ZZ100606`) : décision **`NON_QUALIFIEE`** avec motif et plan d’action 7 jours.
   - `SABRI-DEMO Imane` (`ZZ100707`) : **dérogation temporaire 14 jours** clairement tracée (24/28 j sur poste initial).
   - Employés en poste : `L-EMP-1002` (échéance **à venir** le `2026-12-15/16`), `L-EMP-1006` (`FARAH-DEMO Soukaina`, échéance **due** le `2026-12-02`), `L-EMP-1003` (échéance **en retard** depuis le `2026-09-30`).

---

## Déroulé détaillé en 14 étapes (20 à 30 min)

### Étape 1 — Rappel « prototype / données fictives » (~1 min)
- **Écran :** Barre supérieure + écran d’accueil **Nouvelles Recrues** (optionnel : bandeau de démonstration).
- **Rôle simulé :** `ADMINISTRATION` (`Samira Alami — L-ADM-101`).
- **Action :** Présenter l’objectif de la session, pointer le sélecteur de rôle simulé et rappeler que les données sont stockées uniquement dans le navigateur courant.
- **Résultat attendu :** L’auditoire identifie clairement le périmètre de démonstration, l’absence de connexion à un SI réel et le caractère fictif de chaque dossier.
- **Message métier à expliquer :** Ce prototype sert à valider les parcours opérationnels, les règles métier et l’ergonomie avec les équipes RH, Formation, Qualité et Production avant tout projet d’industrialisation IT.

### Étape 2 — Multi-sites et simulation de rôles (~2 min)
- **Écran :** Barre supérieure (sélecteur de site + sélecteur de rôle + sélecteur de langue FR / EN / AR) + **Nouvelles Recrues**.
- **Rôle simulé :** Bascule `ADMINISTRATION` → `FORMATEUR_TERRAIN` (`Youssef El Amrani — L-TRN-301`) → retour `ADMINISTRATION`.
- **Action :**
  1. Montrer la liste des 3 sites fictifs (`LEONI-BSK`, `LEONI-BRC`, `LEONI-ASB`) et rester sur le site pilote `LEONI Bouskoura`.
  2. Basculer vers `FORMATEUR_TERRAIN` : observer le masquage immédiat des CIN (`ZZ••••01`) dans la liste et dans une fiche détail.
  3. Montrer brièvement la bascule de langue **FR / EN / AR** (passage en RTL pour l’arabe), puis revenir en **FR**.
- **Résultat attendu :** Les CIN complets ne sont visibles que pour `ADMINISTRATION` / `ADMIN` ; les autres rôles voient des identifiants masqués.
- **Message métier à expliquer :** Le cloisonnement par site et par profil évite d’exposer des pièces RH sensibles sur les écrans d’atelier ; dans le prototype, ce changement de rôle est simulé côté navigateur et devra être remplacé par un annuaire d’entreprise en contexte pilote réel.

### Étape 3 — Création / import d’une recrue (~2 min)
- **Écran :** **Nouvelles Recrues** → **Nouvelle recrue** (`TabletRecruitForm`) puis **Import de masse CSV**.
- **Rôle simulé :** `ADMINISTRATION`.
- **Action :**
  1. Ouvrir le formulaire tactile unique `TabletRecruitForm`, montrer le contrôle CIN (clé pivot + alerte antécédent multisite) et l’absence de génération fictive de matricule SAP (`NON_TRANSMIS`).
  2. Fermer sans créer (ou créer une recrue test fictive), puis ouvrir **Import de masse CSV** et charger `docs/demo/demo_recruits_import.csv`.
  3. Lancer la **simulation préalable** sans appliquer (ou appliquer les 3 lignes valides).
- **Résultat attendu :** La simulation détecte 3 lignes conformes (`ZZ200101` à `ZZ200103`) et rejette explicitement la 4e ligne (`19/99/2001` invalide) sans corrompre la base.
- **Message métier à expliquer :** Les contrôles Poka-Yoke bloquent les erreurs de saisie à la source et préservent l’unicité par CIN sans fabriquer de faux matricules RH.

### Étape 4 — École et supports PDF (~2 min)
- **Écran :** **École de Câblage (5j)** → onglets **Assiduité / Décision** et **Supports de formation**.
- **Rôle simulé :** `FORMATEUR_ECOLE` (`Hassan Berrada — L-TRN-201`).
- **Action :**
  1. Repérer `FIKRI-DEMO Nadia` (`ZZ100101`, 3/5 jours validés) pour illustrer une recrue en cours d’école.
  2. Ouvrir l’onglet **Supports de formation**, vérifier les versions publiées et ouvrir un **support PDF réel** (ex. `demo-j1-accueil-securite.pdf`) dans la visionneuse intégrée (pagination, zoom, filigrane de démonstration).
- **Résultat attendu :** Le moteur PDF (`pdfjs-dist`, chargé à la demande) affiche le vrai document PDF multipage avec son badge de version et son bandeau « Support de démonstration ».
- **Message métier à expliquer :** Les supports de formation sont versionnés, consultables sur tablette et stockés hors `localStorage` (IndexedDB pour les fichiers déposés, fichiers réels pour le jeu de démo), évitant la saturation du navigateur.

### Étape 5 — Trois familles d’exercices pratiques (~2 min)
- **Écran :** **École de Câblage (5j)** (ou onglet **Exercices pratiques**).
- **Rôle simulé :** `FORMATEUR_TERRAIN` (`Youssef El Amrani — L-TRN-301`).
- **Action :**
  1. Ouvrir le dossier `HADDAD-DEMO Karim` (`ZZ100202`).
  2. Présenter les **3 familles** structurées (`TERMINAL_INSERTION`, `TAPING`, `ELECTRICAL_TEST`), toutes marquées **`BROUILLON`** en attente de validation des grilles par LEONI.
  3. Montrer que `TERMINAL_INSERTION` est clôturé (`VALIDE_FORMATEUR`), que `TAPING` est en cours (`BROUILLON` avec critères encore `NON_EVALUE`) et que `ELECTRICAL_TEST` n’a pas encore été passé.
- **Résultat attendu :** Aucune note n’est inventée ; les critères non évalués restent `NON_EVALUE` (distincts de `0 %`), et la validation d’un exercice par le formateur n’accorde jamais la qualification production.
- **Message métier à expliquer :** L’évaluation gestuelle suit une grille standardisée et traçable, tout en rappelant que les pondérations et seuils restent des propositions à valider avec les équipes Qualité et Formation.

### Étape 6 — Recommandation explicable d’un poste (~2 min)
- **Écran :** **Affectation & Postes** → onglet **Recommandation intelligente**.
- **Rôle simulé :** `ADMIN` ou `RESPONSABLE_PRODUCTION` (`Karim Benzekri — L-RFM-601`).
- **Action :**
  1. Sélectionner `RAMI-DEMO Salma` (`ZZ100303` — école validée, 0 exercice pratique).
  2. Comparer avec `HADDAD-DEMO Karim` (`ZZ100202` — `TERMINAL_INSERTION` validé).
- **Résultat attendu :** Pour `RAMI-DEMO Salma`, le moteur explicable renvoie **`DONNEES_INSUFFISANTES`** et liste précisément les exercices pratiques manquants au lieu de forcer un score artificiel. Pour `HADDAD-DEMO Karim`, les postes compatibles avec `TERMINAL_INSERTION` apparaissent avec le détail des critères satisfaits et manquants.
- **Message métier à expliquer :** L’aide à l’affectation reste transparente et déterministe : elle explique pourquoi un poste est éligible, incomplet ou déconseillé, et fige un instantané lors de chaque affectation humaine.

### Étape 7 — Carré Magique et échelle graduée (~2 min)
- **Écran :** **Suivi au Poste (28j)** → fiche **Carré Magique**.
- **Rôle simulé :** `FORMATEUR_TERRAIN`.
- **Action :**
  1. Ouvrir la fiche Carré Magique de `MANSOUR-DEMO Youssef` (`ZZ100404`, suivi 28/28 j, 100 % complétude, AQL 99 %).
  2. Montrer ensuite `BENNIS-DEMO Rachid` (`ZZ100606`) où un critère bloquant est évalué à `50 %` (NOK).
- **Résultat attendu :** L’échelle graduée provisoire (`NON_EVALUE`, `0 %`, `25 %`, `50 %`, `75 %`, `100 %`) distingue clairement un critère non évalué d’un échec réel, et un critère bloquant NOK empêche la qualification sans dérogation.
- **Message métier à expliquer :** Le suivi au poste de 28 jours s’appuie sur des observations progressives et un contrôle AQL réellement saisi (aucune valeur AQL par défaut n’est fabriquée).

### Étape 8 — Distinction parcours validé / qualification production (~2 min)
- **Écran :** **Qualification & Passeport** → onglet **Décision & Éligibilité**.
- **Rôle simulé :** `RESPONSABLE_PRODUCTION` (`Karim Benzekri — L-RFM-601`).
- **Action :**
  1. Sélectionner `MANSOUR-DEMO Youssef` (`ZZ100404`) : montrer les deux statuts séparés (**Statut Parcours** vs **Statut Qualification Production** = `PRETE_POUR_DECISION`).
  2. Afficher `BENNIS-DEMO Rachid` (`ZZ100606`, `NON_QUALIFIEE` avec motif de refus, plan d’action et prolongation 7 jours) puis `SABRI-DEMO Imane` (`ZZ100707`, dérogation temporaire 14 jours tracée sur durée de suivi 24/28 j).
- **Résultat attendu :** Terminer l’école ou les 28 jours au poste ne qualifie jamais automatiquement l’opérateur ; la décision finale reste un acte humain explicite, incluant les refus motivés et les dérogations encadrées.
- **Message métier à expliquer :** La séparation stricte entre fin de parcours de formation et habilitation à produire sécurise la prise de décision en atelier et trace aussi bien les refus que les dérogations temporaires.

### Étape 9 — Visas de démonstration non authentifiés (~2 min)
- **Écran :** **Qualification & Passeport** → panneau **Visas & Matrice des droits**.
- **Rôle simulé :** `RESPONSABLE_PRODUCTION` (puis `QUALITE` si démonstration de visa).
- **Action :**
  1. Sur `MANSOUR-DEMO Youssef` (`ZZ100404`), parcourir les 4 visas enregistrés (Formateur Terrain, Shift Leader, Production RFM, Qualité) et pointer la mention explicite **« Visa de démonstration non authentifié »**.
  2. Optionnel (en direct) : cliquer sur **Prononcer la décision finale** (`QUALIFIEE_PRODUCTION`) sur `MANSOUR-DEMO Youssef` pour montrer la création immédiate d’un `QualificationDecisionSnapshot` v1 immuable.
- **Résultat attendu :** Chaque visa est rattaché à une empreinte technique des données évaluées (un changement ultérieur du dossier rendrait les anciens visas obsolètes) et porte la mention de démonstration non authentifiée.
- **Message métier à expliquer :** Le workflow modélise la séparation des rôles et l’invalidation en cas de modification du dossier, mais ces visas sont purement déclaratifs dans le prototype et ne constituent pas une validation électronique juridiquement opposable.

### Étape 10 — Passeport imprimable (~2 min)
- **Écran :** **Qualification & Passeport** → bouton **Consulter / Imprimer le Passeport**.
- **Rôle simulé :** `QUALITE` (`Houda Belkacem — L-QAL-701`) ou `RESPONSABLE_PRODUCTION`.
- **Action :**
  1. Ouvrir le passeport de `TAZI-DEMO Meriem` (`ZZ100505`, Snapshot v1 `QUALIFIEE_PRODUCTION`).
  2. Montrer que toutes les données (identité avec CIN masquée `******05`, parcours école, exercices pratiques, Carré Magique, visas de démonstration, empreinte d’intégrité technique, date cible J+90) proviennent exclusivement de l’instantané figé.
  3. Ouvrir l’aperçu d’impression natif du navigateur (`window.print()`).
- **Résultat attendu :** Le passeport s’affiche en mise en page A4 dédiée et reste invariant même si la fiche recrue vivante est modifiée par la suite (aucun recalcul silencieux).
- **Message métier à expliquer :** Le passeport constitue une photographie figée de la décision au moment où elle a été prise ; l’impression repose sur le navigateur sans dépendre d’un service distant.

### Étape 11 — Employés en poste et matrice (~2 min)
- **Écran :** **Employés en poste & Matrice** → onglets **Matrice de compétences** et **Détail employé**.
- **Rôle simulé :** `RESPONSABLE_PRODUCTION` ou `REFERENT_LEARNING` (`Omar Ouazzani — L-LRN-801`).
- **Action :**
  1. Parcourir la matrice des 6 employés fictifs (`L-EMP-1001` à `L-EMP-1006`) : montrer l’absence de CIN complet, la distinction entre `NON_EVALUE` et `0 %` (`L-EMP-1004`), la co-validation Qualité en attente (`L-EMP-1005`), la mobilité interne sans transfert automatique de qualification (`L-EMP-1004`), et les périodicités configurables **3 / 6 / 12 mois**.
  2. Pointer les trois états d’échéance : **à venir** (`L-EMP-1002`, `2026-12-15/16`), **due** (`L-EMP-1006`, `2026-12-02`), et **en retard** (`L-EMP-1003`, `2026-09-30`).
- **Résultat attendu :** La matrice reflète fidèlement les évaluations versionnées et les échéances calculées sans écraser l’historique.
- **Message métier à expliquer :** Le domaine « Employés en poste » est volontairement séparé du domaine « Nouvelles Recrues » pour gérer la polyvalence, la mobilité inter-postes et les cycles de réévaluation sur le long terme.

### Étape 12 — Centre d’alertes sans e-mail (~2 min)
- **Écran :** **Centre d’Alertes**.
- **Rôle simulé :** `REFERENT_LEARNING` ou `ADMIN`.
- **Action :**
  1. Filtrer les alertes actives (échéances employés + requalification J+90 de `TAZI-DEMO Meriem` prévue au `2026-12-09`).
  2. Cliquer sur un lien profond d’une alerte (employé ou recrue) pour ouvrir directement le dossier concerné, puis revenir acquitter ou traiter une alerte avec commentaire.
- **Résultat attendu :** Les alertes internes affichent clairement les gravités (`OVERDUE` / En retard, `DUE` / Échue aujourd’hui, `WARNING` / `INFO` / À venir), les liens profonds ouvrent le bon dossier, et aucune action ne déclenche d’envoi d’e-mail ni de modification automatique de qualification.
- **Message métier à expliquer :** L’alerte est un outil de pilotage visuel interne qui attire l’attention des responsables avant expiration, tout en laissant la réévaluation et la décision entièrement sous contrôle humain.

### Étape 13 — SAP limité au CSV (~2 min)
- **Écran :** **Nouvelles Recrues** → bouton **Liaison SAP CSV** (`SAPLiaisonModal`).
- **Rôle simulé :** `ADMINISTRATION`.
- **Action :**
  1. Montrer l’export CSV des recrues en attente de matricule (`NON_TRANSMIS`).
  2. Dans l’onglet **Réconciliation retour SAP**, importer `docs/demo/demo_sap_reconciliation.csv` et lancer la **prévisualisation**.
  3. Montrer le bilan détaillé : **2 lignes valides** (`ZZ100101` → `SAP-DEMO-9001`, `ZZ100808` → `SAP-DEMO-9002`), **1 conflit** (`ZZ100505` déjà réconcilié avec `SAP-DEMO-5005`), **2 erreurs** (`ZZ999999` inconnu, `ZZ100202` matricule vide).
  4. Appliquer les lignes valides, puis **ré-importer le même fichier** pour démontrer la détection de **rejeu idempotent** (`0` nouvelle écriture).
- **Résultat attendu :** Les 2 matricules valides sont réconciliés, le conflit et les erreurs sont isolés et journalisés, et le second import identique est reconnu comme rejeu sans doublon.
- **Message métier à expliquer :** L’échange avec SAP est volontairement limité à un adaptateur de fichiers CSV manuels, traçables et idempotents ; il n’existe aucune interface réseau ni connexion directe vers SAP.

### Étape 14 — Limites et prérequis IT pour production (~2 min)
- **Écran :** **Audit & Sauvegardes** (aperçu du journal local et des snapshots v10) + synthèse orale.
- **Rôle simulé :** `ADMIN`.
- **Action :** Montrer l’historique d’audit local et rappeler les avertissements explicites affichés dans l’interface et dans `/api/health`.
- **Résultat attendu :** L’auditoire repart avec une vision lucide des travaux nécessaires avant tout pilote sur données réelles.
- **Message métier à expliquer :**
  - **Limites du prototype actuel :** persistance locale navigateur (`localStorage` + `IndexedDB`) non chiffrée et non partagée, rôles simulés sans authentification, journal d’audit local basé sur l’horloge du poste, aucun connecteur SAP direct, aucun e-mail, aucune validation électronique certifiée, grilles pratiques et barème Carré Magique encore en version provisoire.
  - **Prérequis IT avant pilote sur données réelles :** authentification SSO/OIDC (Azure AD / Entra ID) avec contrôle d’accès vérifié côté serveur, base de données centrale sauvegardée et journal d’audit serveur, coffre-fort documentaire chiffré, revue sécurité/protection des données (CNDP / cadres internes LEONI), validation formelle des grilles par Qualité/Formation, et spécification officielle des interfaces SI si souhaité.
