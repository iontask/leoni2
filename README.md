# LEONI QualiTrack — Plateforme Industrielle d'Intégration & Qualification

> **Prototype de démonstration** du parcours d’intégration et de qualification des opérateurs de câblage automobile (sites fictifs / de démonstration). Les données sont stockées localement dans le navigateur (`localStorage`) et **ne doivent contenir aucun document personnel réel**. Ce prototype ne prétend pas à une conformité RGPD, CNDP, IATF 16949 ou VDA 6.3 en l'état.

---

## 1. Vue d'Ensemble & Périmètre Métier

Le système modélise le parcours d'un opérateur de câblage automobile sur **33 jours ouvrés** (+ requalification à 90 jours) :
- **École de Formation (5 jours) :** Sécurité, 5S, ergonomie, gestuelle de base, connectique et contrôle qualité (Assiduité 100%, tests théoriques et pratiques $\ge 14/20$).
- **Exercices Pratiques Structurés (Phase 2A) :** Suivi structuré sur 3 familles (`TAPING` Enrubannage, `TERMINAL_INSERTION` Insertion de bornes & verrouillage, `ELECTRICAL_TEST` Tests électriques) avec grilles versionnées en statut `BROUILLON` (*à valider par LEONI*), évaluation graduée `NON_EVALUE / 0 / 25 / 50 / 75 / 100 %`, traçabilité des versions et annulations motivées, sans stockage binaire en `localStorage`. La validation formateur d'un exercice pratique **ne constitue pas une qualification production LEONI** et **ne remplace pas une co-validation Qualité**. Les anciens rapports `GestureEvaluationReport` (`/20`) sont conservés en lecture seule comme historique de démonstration.
- **Affectation & Recommandation Explicable des Postes (Phase 2B) :** Moteur pur et déterministe (`src/engine/assignmentRecommendationEngine.ts`) évaluant les exigences pratiques configurées par poste (`WorkstationPracticalRequirement`) à partir des tentatives pratiques structurées valides. Le statut métier (`COMPATIBLE`, `COMPATIBLE_AVEC_ACCOMPAGNEMENT`, `NON_RECOMMANDE`, `DONNEES_INSUFFISANTES`) prime toujours sur le score indicatif secondaire et reste strictement séparé du besoin de production ; aucune validation pratique, score ou qualification n'est jamais fabriqué lors de l'affectation ou d'une dérogation. Les grilles restant en `BROUILLON`, toute recommandation est présentée comme une **aide à la décision de démonstration à valider par LEONI**.
- **Suivi au Poste (28 jours) :** Tutorat au poste, objectifs quotidiens Qualité (Q) et Productivité (P), grille d'évaluation **Carré Magique** en 3 phases (Niveau I : 0,24, Niveau L : 0,50, Niveau U : 0,26) utilisant l'**échelle provisoire à valider par LEONI** (`0 / 25 / 50 / 75 / 100 %` + `NON_EVALUE`, version `LEONI_5_LEVELS_DRAFT_V1`).
- **Distinction stricte en 4 volets :** le système distingue explicitement le **score pondéré**, la **complétude d'évaluation** (`Non évalué` distinct de `0 %`), la **conformité sur critères bloquants** (niveau minimal paramétrable, par défaut `100 %` en hypothèse de démonstration) et la **décision humaine finale** (une proposition automatique ne remplace jamais la décision humaine).
- **Règle des 4 Défauts par Jour :** Tout dépassement de 4 défauts sur un jour bloque l'autonomie et déclenche une prolongation du cursus.
- **Qualification Production, Co-validation Qualité & Visas Formalisés (Phase 3A) :** Séparation stricte entre le **parcours d'intégration validé** (`RecruitLifecycle: PARCOURS_VALIDE`) et la **qualification production LEONI** (`ProductionQualificationStatus: QUALIFIEE_PRODUCTION`). La fin des 5 jours d'école, la fin des 28 jours de suivi, un score ou une recommandation ne qualifient jamais en production. Les visas sont des **visas de démonstration non authentifiés** (zéro PIN, aucune signature électronique certifiée) liés par empreinte aux données validées (obsolescence automatique en cas de modification, refus motivé et révocation historisée), avec co-validation Qualité des exercices pratiques lorsque le poste l'exige, séparation des rôles sur poste critique, matrice de droits versionnée (`PROVISOIRE_A_VALIDER_LEONI`), et **instantané immuable de décision** (`QualificationDecisionSnapshot`, CIN masqué uniquement, prêt pour le passeport).
- **Passeport Individuel de Qualification & Impression A4 (Phase 3B) :** Consultation et impression/enregistrement PDF via le navigateur (`window.print()`, `@page` A4 portrait par défaut + variante paysage, aucun faux service PDF distant) produits **exclusivement** à partir d'un `QualificationDecisionSnapshot` figé et de son `passportReadySummary` (aucun recalcul silencieux, invariance historique absolue, sélecteur de versions `ACTIVE` / `REMPLACEE` / `ROUVERTE` / `REVOQUEE`, aperçu de préparation filigrané `BROUILLON – NON VALIDÉ` si aucune décision finale n'existe, courbe d'apprentissage honnête issue uniquement d'observations datées réelles avec tableau textuel accessible, vérification non destructive de l'empreinte technique, trilingue FR/EN/AR avec RTL arabe et journalisation locale sans CIN complète).
- **Supports de Formation, Consultation PDF Réelle & Stockage Binaire IndexedDB (Phase 4) :** Tous les faux supports PDF/VIDEO pointant vers des images externes Unsplash ont été supprimés et remplacés par de véritables fichiers locaux de démonstration dans `public/demo-supports/` (PDF multi-pages réels `%PDF-`, image PNG, capsule MP4, illustration SVG locale), clairement identifiés comme *« Support fictif de démonstration – non validé par LEONI »*. Intégration d'une visionneuse PDF réelle (`pdfjs-dist` avec worker bundlé localement par Vite, sans CDN externe, navigation pages, zoom, rotation, gestion explicite des PDF corrompus ou protégés par mot de passe, support FR/EN/AR sans inverser le canvas PDF). Ouverture réelle des pièces autorisées depuis la fiche recrue (`RecruitDetailModal`) avec vérification préalable du rôle simulé, journalisation sans CIN complet, et gestion des pièces sans binaire. Les nouveaux fichiers binaires (pièces recrues et supports) sont validés par signature binaire (*magic bytes*, refus des fichiers vides, trop volumineux, faux PDF, contenus actifs HTML/JS/SVG et refus explicite des `.ppt/.pptx` sans conversion fictive) et stockés hors `localStorage` dans **IndexedDB** sous identifiants opaques ; l'ouverture d'un support ne vaut jamais maîtrise pédagogique ni validation d'école.
- **Employés en Poste, Matrice de Compétences & Cycles de Réévaluation 3 / 6 / 12 Mois (Phase 5) :** Domaine `Employee` strictement distinct de `Recruit` (identité minimale uniquement : matricule, identifiant national masqué optionnel, nom, prénom, site, équipe, segment, ligne, poste principal, statut ; aucun téléphone, adresse, date de naissance, CIN complet ou document personnel). Matrice de compétences distinguant `NON_EVALUE` de `0 %`, évaluations versionnées sans écrasement, qualification par poste exigeant compétences valides + visas de démonstration + décision humaine (100 % seul ≠ `ACTIVE`), mobilité/changement de poste sans transfert automatique de qualification active, cycles configurables **3 / 6 / 12 mois** (priorité individuelle > poste > globale provisoire à valider par LEONI, règle de fin de mois et années bissextiles, injection de date de référence déterministe), **import CSV de démonstration** (*« Import CSV de démonstration – aucune connexion SAP configurée »*, prévisualisation, détection de doublons, rejeu idempotent, colonnes sensibles ignorées), et passerelle contrôlée depuis une recrue `QUALIFIEE_PRODUCTION` sans modifier son dossier ni son passeport.
- **Centre d'Alertes Internes avant Échéance (Phase 6) :** Moteur pur et déterministe (`src/engine/competencyAlertsEngine.ts`) couvrant les **nouvelles recrues qualifiées production** (requalification J+90 uniquement sur date fiable — toute date manquante/historique non fiable est isolée en anomalie de données sans jamais fabriquer de fausse échéance) et les **employés en poste** (qualifications par poste 3/6/12 mois et compétences évaluées via `Phase6DueDateCandidate`). Règles provisoires versionnées (`PROVISOIRE_A_VALIDER_LEONI`, jalons par défaut `J-30 / J-15 / J-7`, seuil retard `J+1`), synchronisation idempotente par clé fonctionnelle, cycle de vie traçable (`ACTIVE`, `ACKNOWLEDGED` n'arrêtant jamais la montée de sévérité et ne valant jamais réévaluation, `RESOLVED` auto/manuel motivé, `CANCELLED` motivé avec historique append-only), filtres multi-critères, visibilité par rôle simulée, export CSV sans CIN ni donnée personnelle sensible et **zéro envoi d'e-mail** (*« Alertes internes de démonstration uniquement. Aucun e-mail n’est envoyé. »* — `LocalInAppNotificationService`, aucun appel réseau ni modification automatique de qualification/compétence).
- **Requalification à 90 Jours :** Calcul déterministe à date injectée (`referenceDateIso`, aucune date codée en dur) pour les critères R1 à R7 du *Carré Fermé* (Total 1,00) ou rétrogradation au Niveau L si écarts constatés.
- **Liaison SAP & Échanges CSV Sécurisés (Phase 7) :** *« Adaptateur CSV de démonstration – aucune connexion directe à SAP configurée. »* Parseur/exportateur CSV RFC 4180 partagé (`src/utils/csvUtils.ts`, BOM UTF-8, CRLF/LF, guillemets échappés `""`, champs multilignes, taille max, détection déterministe du séparateur `;` / `,`, protection documentée contre l'injection de formules `=`, `+`, `-`, `@` sans altérer les CIN, matricules ni dates ISO, masquage automatique du CIN selon le rôle simulé, zéro base64/pièce jointe), prévisualisation obligatoire avant application, réconciliation idempotente sans écrasement silencieux des conflits de matricule (résolution humaine motivée conservant l'historique `historiqueMatriculesSAP`), détection des rejeux par empreinte, rapport d'erreurs CSV sans CIN complet et historique persistant des lots (`SapCsvBatch`).
- **Sécurité des Dépendances (`ws`) :** La vulnérabilité transitive `GHSA-37g9-w4hg-h9qr` introduite par `@google/genai@2.31.0 -> ws@8.22.0` (dépendance de production) est corrigée par un override npm ciblé (`"overrides": { "ws": "^8.23.1" }`) compatible avec la plage déclarée `^8.18.0`, sans mise à niveau majeure de Vite, React, TypeScript, Vitest ni `@google/genai`.

---

## 2. Ce que le prototype fait réellement vs. ce qui est simulé ou local

### A. Capacités fonctionnelles réellement exécutées par le prototype
- **Parcours Nouvelles Recrues (33j + 90j) :** Dossiers recrues, pointage école 5 jours, banque de questions et passation de tests, décision de fin d'école sans notes pré-remplies fabriquées, exercices pratiques structurés sur 3 familles (`TAPING`, `TERMINAL_INSERTION`, `ELECTRICAL_TEST`), recommandation explicable des postes (`assignmentRecommendationEngine`), suivi quotidien 28 jours et Carré Magique gradué (`carreMagiqueEngine`), séparation stricte entre parcours validé et qualification production (`qualificationEligibilityEngine`), visas liés par empreinte aux données validées et instantanés de décision immuables (`QualificationDecisionSnapshot`).
- **Passeport de Qualification A4 (Phase 3B) :** Produit exclusivement depuis un `QualificationDecisionSnapshot` figé (aucun recalcul silencieux), impression native via `window.print()`, trilingue FR/EN/AR avec RTL arabe.
- **Supports de Formation & Pièces Recrues (Phase 4) :** Visionneuse PDF réelle (`pdfjs-dist` bundlé localement, sans CDN), validation binaire par *magic bytes*, gestion de versions immuables (`BROUILLON` / `PUBLIE` / `ARCHIVE`), stockage binaire hors `localStorage` dans `IndexedDB` sous identifiants opaques.
- **Employés en Poste & Matrice de Compétences (Phase 5) :** Domaine `Employee` distinct de `Recruit` (identité minimale uniquement), évaluations de compétences versionnées, qualifications par poste distinctes des compétences, mobilité sans transfert automatique de qualification, cycles configurables **3 / 6 / 12 mois** calculés par moteur pur UTC, passerelle contrôlée depuis une recrue `QUALIFIEE_PRODUCTION`.
- **Centre d'Alertes Internes (Phase 6) :** Moteur pur et déterministe couvrant la requalification J+90 des recrues qualifiées (sur date fiable uniquement) et les échéances 3/6/12 mois des employés en poste, synchronisation idempotente, suivi `ACTIVE / ACKNOWLEDGED / RESOLVED / CANCELLED`, isolement des anomalies de dates sans fabrication de date.
- **Adaptateur CSV SAP Local (Phase 7) :** Parseur/exportateur CSV RFC 4180 partagé (`src/utils/csvUtils.ts`), protection anti-injection de formules, prévisualisation obligatoire, réconciliation idempotente des matricules, résolution humaine motivée des conflits, historique persistant des lots (`SapCsvBatch`).
- **Moteur d'Indicateurs Unique (`src/engine/metrics.ts`) :** Source unique de calcul consolidé sans chiffres fictifs (`null` / « Données insuffisantes » lorsque les données manquent).

### B. Ce qui est simulé, local ou volontairement absent
- **Persistance locale navigateur :** `localStorage` (schéma **v10**, **35 collections JSON**) + `IndexedDB` (`leoni_qualitrack_binary_docs_v1`). Non chiffré, non multi-utilisateurs, non infalsifiable.
- **Rôles simulés (aucune authentification réelle) :** Le sélecteur de profil est une simulation d'interface ; l'en-tête `x-user-role` transmis au serveur ne constitue ni une authentification ni un RBAC serveur sécurisé.
- **Visas de démonstration non authentifiés :** Aucune signature électronique qualifiée/certifiée, aucun code PIN sécurisé, aucune valeur probante juridique.
- **Aucune connexion SAP directe :** Les échanges SAP se limitent à des imports/exports CSV locaux (*« Adaptateur CSV de démonstration – aucune connexion directe à SAP configurée. »*).
- **Aucun envoi d'e-mails ni notification externe :** Alertes strictement internes (`LocalInAppNotificationService`, `emailSent: false`, zéro appel réseau).
- **Proxy OCR / IA optionnels et désactivés par défaut :** `server.ts` expose `/api/ocr/*` et `/api/gemini/*` uniquement si `OCR_SPACE_API_KEY` ou `GEMINI_API_KEY` sont configurées côté serveur. Sans ces clés, ces services renvoient une indisponibilité explicite sans fallback simulé.
- **Aucune conversion PowerPoint fictive ni antivirus client :** Les fichiers `.ppt/.pptx` sont refusés avec message explicite ; aucun antivirus n'est exécuté dans le navigateur.

---

## 3. Hypothèses Métier à Valider par LEONI

Les paramètres et grilles suivants sont fournis à titre **provisoire de démonstration** et doivent être validés par les équipes LEONI (RH Learning, Production, Qualité) avant tout pilote réel :
1. **Échelle d'évaluation graduée (`LEONI_5_LEVELS_DRAFT_V1`) :** niveaux `NON_EVALUE / 0 / 25 / 50 / 75 / 100 %` et correspondances de seuils.
2. **Grilles d'exercices pratiques (Phase 2A) :** les 3 familles initiales (`EX-TAPING-01`, `EX-INSERTION-01`, `EX-ELEC-01`) restent en statut `BROUILLON` (*sans tolérances ni paramètres de banc inventés*).
3. **Exigences pratiques par poste & recommandation (Phase 2B) :** règles d'exigences configurées en démonstration et statuts d'aide à la décision.
4. **Critères bloquants & pondérations Carré Magique :** seuil minimal par défaut `100 %` sur critères bloquants, seuils de score et règle des `> 4 défauts/jour`.
5. **Matrice des droits de validation (`PROVISOIRE_A_VALIDER_LEONI`) :** rôles habilités aux visas, co-validations Qualité, dérogations et séparation des rôles sur postes critiques.
6. **Cycles de réévaluation (Phase 5) :** périodicité globale par défaut (`12 mois`), règles par poste (`3 / 6 / 12 mois`) et seuil « bientôt due » (`30 jours`).
7. **Règles d'alertes internes (Phase 6) :** jalons par défaut `J-30 / J-15 / J-7`, seuil retard `J+1` et destinataires par rôle.

---

## 4. Prérequis Indispensables Avant un Pilote sur Données Réelles ou Mise en Production

1. **Authentification & RBAC serveur :** Intégration SSO/OIDC (ex. Entra ID / ADFS LEONI) et contrôle d'accès vérifié côté serveur par jeton signé (suppression de la confiance dans `x-user-role`).
2. **Base de données serveur chiffrée & audit immuable :** Remplacement de `localStorage` par une base relationnelle/documentaire serveur chiffrée au repos et en transit, avec journal d'audit serveur en ajout seul horodaté par horloge de confiance.
3. **Stockage documentaire sécurisé :** Remplacement d'`IndexedDB` par un stockage objet serveur chiffré avec scan antivirus serveur, contrôle d'accès par jeton signé et politique de rétention/purge.
4. **Signature & conformité réglementaire :** Revue formelle RGPD, CNDP (Loi 09-08 Maroc), IATF 16949 et VDA 6.3 ; mise en place de signatures électroniques certifiées si exigées par la gouvernance qualité.
5. **Intégration SAP & notifications :** Spécification et sécurisation d'un flux SAP officiel validé par l'IT LEONI et d'un moteur d'envoi d'e-mails/escalades gouverné si souhaité.
6. **Retrait des jeux de démonstration :** Remplacement des jeux de démonstration fictifs (`mockData.ts`, `employeeDemoData.ts`, `docs/demo/`) par l'amorçage des référentiels réels validés par LEONI.

---

## 5. Limites des Snapshots JSON face aux Binaires IndexedDB

- Un export de sauvegarde JSON (**schéma v10**, **35 collections**, empreinte non cryptographique `CHK-V10-`) contient **uniquement les métadonnées légères** (`contientBinaires: false`). Les fichiers binaires (PDF, images, vidéos) stockés localement dans `IndexedDB` ne sont **jamais** inclus dans l'export JSON, et tout `data:...;base64` interdit provoque un rejet atomique de la restauration sans altérer l'état en mémoire.
- Lors de la restauration d'un snapshot JSON sur un autre navigateur ou après vidage d'`IndexedDB`, les métadonnées des pièces et supports sont préservées mais les fichiers binaires absents sont explicitement signalés (`missingBinaryDocumentsCount`) et marqués `BINAIRE_ABSENT_APRES_RESTAURATION`.

---

## 6. Installation, Tests, Build et Démarrage (Port 3000)

### Prérequis
- Node.js $\ge 18$ et npm

### Commandes de vérification et démarrage
```bash
# Installation reproductible des dépendances (ou npm install)
npm ci

# Vérification TypeScript
npm run lint

# Suite complète de tests automatisés (Vitest)
npm test

# Build de production (code-splitting React.lazy + worker PDF.js local)
npm run build

# Démarrage du serveur sur le port 3000 (respecte --port 3000 et PORT)
npm run dev
# ou explicitement :
npx tsx server.ts --port 3000
```

Points de contrôle HTTP locaux attendus :
- `GET http://127.0.0.1:3000/` → `200 OK` (application SPA)
- `GET http://127.0.0.1:3000/api/health` → `200 OK` (`{ "status": "ok", ... }`)

---

## 7. Sécurité des Dépendances (`ws`)

La vulnérabilité transitive `GHSA-37g9-w4hg-h9qr` (DoS sur `ws < 8.23.1`) était introduite par la dépendance de production `@google/genai@2.31.0 -> ws@8.22.0`. Elle est corrigée par un override ciblé dans `package.json` :
```json
"overrides": {
  "ws": "^8.23.1"
}
```
Cet override est strictement compatible avec la plage semver déclarée par `@google/genai` (`^8.18.0`), résout `ws@8.23.1` (`npm audit`: **0 vulnérabilité** en production et en développement), et évite toute montée de version majeure non maîtrisée de Vite, React, TypeScript, Vitest ou `@google/genai`.

---

## 8. Documentation Détaillée & Kit de Démonstration

- [Scénario de Présentation 20–30 min (`docs/DEMO_SCRIPT_FR.md`)](./docs/DEMO_SCRIPT_FR.md)
- [Checklist de Recette Visuelle et Manuelle (`docs/MANUAL_ACCEPTANCE_CHECKLIST_FR.md`)](./docs/MANUAL_ACCEPTANCE_CHECKLIST_FR.md)
- [Générateur Reproductible du Jeu de Démonstration (`scripts/generate-demo-scenario.ts`)](./scripts/generate-demo-scenario.ts) → produit `docs/demo/demo_scenario_snapshot_v10.json`, `docs/demo/demo_sap_reconciliation.csv` et `docs/demo/demo_recruits_import.csv`
- [Schéma des Données & Modèle Entités (`docs/DATA_SCHEMA.md`)](./docs/DATA_SCHEMA.md)
- [Guide d'Administration du Paramétrage (`docs/ADMIN_PARAMETERS_GUIDE.md`)](./docs/ADMIN_PARAMETERS_GUIDE.md)
- [Spécification & Modèle d'Import CSV (`docs/IMPORT_TEMPLATE_GUIDE.md`)](./docs/IMPORT_TEMPLATE_GUIDE.md)
- [Variables d'Environnement (`.env.example`)](./.env.example)
