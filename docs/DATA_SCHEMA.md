# Spécification du Schéma de Données (Data Schema) — LEONI QualiTrack

Ce document détaille les modèles de données utilisés dans le prototype LEONI QualiTrack (métadonnées dans `localStorage` **schéma v10**, **35 collections persistées** + fichiers binaires hors `localStorage` dans `IndexedDB` `leoni_qualitrack_binary_docs_v1`). Ce stockage local navigateur est réservé aux données fictives de démonstration et ne constitue pas une base sécurisée, chiffrée ou certifiée IATF 16949.

---

## 1. Modèle Recrue (`Recruit`)

| Champ | Type | Nullable | Description & Règles Métier |
| :--- | :--- | :--- | :--- |
| `id` | `string` | Non | Identifiant technique unique (`rec-...` ou `UUID`) |
| `cin` | `string` | Non | Numéro de Carte Nationale d'Identité (clé d'unicité candidat, indexée) |
| `matricule` | `string` | Oui | Matricule officiel SAP RH (attribué après réconciliation) |
| `statutLiaisonSAP` | `enum` | Non | `NON_TRANSMIS`, `TRANSMIS_EN_ATTENTE_MATRICULE`, `RECONCILIE` |
| `nom` | `string` | Non | Nom de famille de l'opérateur |
| `prenom` | `string` | Non | Prénom de l'opérateur |
| `dateNaissance` | `string` | Non | Date de naissance au format ISO `AAAA-MM-JJ` |
| `telephone` | `string` | Non | Numéro de téléphone de contact (donnée sensible protégée) |
| `siteId` | `string` | Non | Identifiant du site de rattachement (`site-bsk`, `site-brc`, `site-asb`) |
| `dateEntree` | `string` | Non | Date de premier jour d'intégration au format ISO `AAAA-MM-JJ` |
| `statut` | `enum` | Non | `EN_ECOLE`, `EN_APPRENTISSAGE_POSTE`, `QUALIFIE_AUTONOME`, `NON_QUALIFIE_PROLONGATION` |
| `groupeEcoleId` | `string` | Oui | Foj de formation en école de câblage |
| `segmentPrevisionnel` | `string` | Oui | Segment de production pressenti |
| `ecoleJoursValides` | `number` | Non | Nombre de jours d'école validés (0 à 5) |
| `ecoleValidee` | `boolean` | Non | `true` si l'opérateur a réussi l'école de formation |
| `ecoleScoreTheorie` | `number` | Oui | Note d'examen théorique sur 20 |
| `ecoleScorePratique` | `number` | Oui | Note d'évaluation pratique sur 20 (historique école — ne satisfait plus les exigences pratiques structurées Phase 2B) |
| `typologiePoste` | `enum` | Oui | Typologie de poste affectée (`PLANCHE_ASSEMBLAGE`, `TOUFIX_CLIPSAGE`, etc.) |
| `ligneAffectation` | `string` | Oui | Ligne de production d'affectation |
| `segmentAffectation` | `string` | Oui | Segment de production confirmé |
| `joursSuiviCompletes`| `number` | Non | Nombre de jours de suivi au poste complétés (0 à 28) |
| `carreMagiquePointsConformes` | `number` | Non | Champ hérité (points conformes sur 16) conservé sans réécriture pour compatibilité historique |
| `carreMagiqueScorePourcent` | `number` | Oui | Score Carré Magique calculé via l'échelle graduée (0 à 100 %, `null` si aucun critère évalué) |
| `carreMagiqueCompletudePourcent` | `number` | Oui | Pourcentage de critères Phases 1-3 effectivement évalués (distinct de `0 %`) |
| `carreMagiqueEvaluationScaleVersion` | `string` | Oui | Identifiant de la grille utilisée (ex. `LEONI_5_LEVELS_DRAFT_V1`) |
| `tauxRespectAQL` | `number` | Oui | Pourcentage de conformité aux audits qualité de ligne |
| `qualifiee` | `boolean` | Non | Champ hérité (compatibilité) synchronisé uniquement après décision production ou migration historique |
| `parcoursStatut` | `enum` (`RecruitLifecycle`) | Oui | Phase 3A : `EN_ECOLE`, `EN_APPRENTISSAGE_POSTE`, `PARCOURS_A_COMPLETER`, `PARCOURS_VALIDATION_EN_ATTENTE`, `PARCOURS_VALIDE`, `PROLONGATION`, `ARCHIVE` |
| `qualificationProductionStatut` | `enum` (`ProductionQualificationStatus`) | Oui | Phase 3A : `NON_DEMANDEE`, `INCOMPLETE`, `PRETE_POUR_DECISION`, `QUALIFIEE_PRODUCTION`, `NON_QUALIFIEE`, `SUSPENDUE`, `EXPIREE` |
| `qualificationHistorique` | `object` | Oui | Métadonnées explicites posées en migration `v5 -> v6` sur les anciens `QUALIFIE_AUTONOME` (avertissement non équivalent, zéro visa rétroactif fabriqué) |
| `derniereDecisionSnapshotId` | `string` | Oui | Référence vers le dernier instantané immuable `QualificationDecisionSnapshot` |
| `versionDecisionQualificationCourante` | `number` | Oui | Compteur de version de décision (incrémenté lors d'une réouverture autorisée) |
| `visaQualite` | `boolean` | Non | Indicateur d'affichage hérité (les visas officiels Phase 3A sont stockés dans `roleValidations` comme « Visa de démonstration non authentifié ») |
| `visaProduction` | `boolean` | Non | Indicateur d'affichage hérité (les visas officiels Phase 3A sont stockés dans `roleValidations` comme « Visa de démonstration non authentifié ») |
| `traceAffectation` | `object` | Oui | Traçabilité d'affectation enrichie Phase 2B (`recommendationSnapshotId`, `statutRecommandationInitial`, `estDerogation`, `motifDerogation`, `affecteParRoleSimule`) |
| `estArchive` | `boolean` | Non | Indicateur de soft-delete (aucune suppression définitive) |
| `motifArchivage` | `string` | Oui | Motif circonstancié d'archivage obligatoire |

---

## 2. Modèle Carré Magique (`CarreMagiqueSheet`) & Échelle Provisoire

Structure modélisant la grille d'évaluation en 3 phases sur 28 jours + requalification à 90 jours :

- **Phase 1 (Niveau I) — 4 premiers jours :** Somme des coefficients = `0,24`.
- **Phase 2 (Niveau L) — 10 premiers jours :** Somme des coefficients = `0,50`.
- **Phase 3 (Niveau U) — Jusqu'au 28e jour :** Somme des coefficients = `0,26`.
- **Total pondéré (Phases 1 + 2 + 3) :** `1,00` (vérifié automatiquement par `CarreMagiqueEngine.validateCoefficients`).
- **Requalification à 90 Jours :** Critères R1 à R7 pour l'obtention du *Carré Fermé* (Total `1,00`).

### 2.1 Échelle d'évaluation graduée (`LEONI_5_LEVELS_DRAFT_V1`)

> **Statut : Échelle provisoire à valider par LEONI (RH Learning & Qualité).** Elle ne constitue pas une norme officielle LEONI validée.

| Valeur (`EvaluationValue`) | Facteur | Libellé provisoire (FR) | Remarque métier |
| :--- | :--- | :--- | :--- |
| `'NON_EVALUE'` | — (`0` au score, exclu de la complétude) | Pas encore évalué | Strictement distinct de `0 %` ; rend la proposition incomplète / bloquée |
| `0` | `0,00` | Non maîtrisé | Évalué (inclus dans la complétude) |
| `25` | `0,25` | Notion initiale | Évalué |
| `50` | `0,50` | Partiellement maîtrisé, accompagnement nécessaire | Évalué |
| `75` | `0,75` | Maîtrisé avec contrôle renforcé | Non conforme sur critère bloquant si le seuil requis est `100 %` |
| `100` | `1,00` | Autonome et conforme | Conforme |

- **Contribution d'un critère :** `coefficient × (niveau / 100)` (arrondi uniquement en fin de phase et au score global).
- **Métadonnées par critère (`CarreMagiqueCriterion`) :** `niveauEvaluation`, `statutHistoriqueOrigine`, `niveauRequis`, `evaluationScaleVersion`, `evaluatedAt`, `evaluatedBy`, `observation`.
- **Protection de l'historique clôturé (`CarreMagiqueSheet`) :** `versionEvaluation`, `estCloturee`, `instantaneeHistorique` (score et décision d'origine figés contre toute réécriture silencieuse), `decisionHumaineFinale`. Toute réévaluation sur fiche clôturée passe par l'ouverture explicite d'une nouvelle version (`v2`, `v3`, ...).
- **Migration contrôlée `v2 -> v3 -> v4 -> v5` :** `OK -> 100`, `NOK -> 0`, `NON_EVALUE -> 'NON_EVALUE'` (aucun niveau `25`, `50` ou `75` n'est jamais créé rétroactivement). En `v3 -> v4`, ajout des 2 collections d'exercices pratiques (`practicalExerciseDefinitions` et `practicalExerciseAttempts`) avec sauvegarde préalable `v3`. En `v4 -> v5`, migration strictement additive et idempotente avec sauvegarde préalable des clés brutes `v4` (`leoni_qualitrack_migration_backup_v4`), ajout de la 23e collection `assignmentRecommendationSnapshots`, initialisation des `exigencesPratiques` de démonstration uniquement sur les postes n'ayant pas encore ce champ (un tableau `[]` configuré par l'utilisateur est préservé) et checksums `CHK-V5-` (restauration rétrocompatible `v1.8 / v2 / v3 / v4 / v5`).

---

## 2.2 Modèle d'Exercices Pratiques Structurés (`PracticalExerciseDefinition` & `PracticalExerciseAttempt` — Phase 2A)

Trois familles explicites (`PracticalExerciseFamily`) sont modélisées dans `src/types/practicalExercises.ts` :
- `TAPING` — Enrubannage (grille initiale `EX-TAPING-01`, 6 critères) ;
- `TERMINAL_INSERTION` — Insertion de bornes & verrouillage (grille initiale `EX-INSERTION-01`, 7 critères) ;
- `ELECTRICAL_TEST` — Tests électriques (grille initiale `EX-ELEC-01`, 7 critères).

### Règles de gouvernance et intégrité (Phase 2A)
- **Statut initial `BROUILLON` :** Les 3 grilles initiales sont marquées `statut: 'BROUILLON'` avec la mention explicite *« Grille de démonstration à valider par LEONI »*, sans tolérances, tensions, courants ni paramètres de banc inventés.
- **Évaluation par critère (`PracticalExerciseCriterionEvaluation`) :** Réutilise `EvaluationValue` (`'NON_EVALUE' | 0 | 25 | 50 | 75 | 100`) avec distinction stricte `NON_EVALUE` vs `0 %`, moyenne indicative non pondérée sur les seuls critères évalués, identification des critères obligatoires non évalués et des critères critiques sous seuil.
- **Proposition calculée vs décision humaine :**
  - Proposition : `INCOMPLETE` | `A_REVOIR` | `PRETE_POUR_VALIDATION`.
  - Décision humaine formateur (`decisionHumaine`) : `VALIDE_FORMATEUR` (impossible si `INCOMPLETE` ou critère critique non conforme) ou `REPRISE_DEMANDEE`, avec commentaire obligatoire.
  - Drapeaux explicites `neConstituePasQualificationProduction: true` et `neRemplacePasCoValidationQualite: true`. La validation d'un exercice pratique **ne modifie pas** `Recruit.statut`, `Recruit.qualifiee`, `Recruit.testPratiqueValide` ni `Recruit.testPratiqueScore`.
- **Immutabilité et versionnage :** Chaque tentative embarque un instantané immuable `definitionSnapshot`. Une tentative `COMPLETE` ne peut être réécrite : toute réévaluation crée une nouvelle version liée par `tentativePrecedenteId` avec motif obligatoire ; toute annulation (`ANNULEE`) conserve la tentative dans l'historique avec motif obligatoire.
- **Zéro binaire en `localStorage` :** `PracticalExerciseEvidenceMetadata` stocke uniquement des métadonnées (nom, type MIME, taille, date, résumé) ; tout `data:` base64 est rejeté à la persistance et à la restauration de snapshot.
- **Cohabitation avec l'historique `/20` :** Les anciens `GestureEvaluationReport` (`gestureReports`) restent conservés en lecture seule comme historique de démonstration.

---

## 2.3 Exigences Pratiques par Poste & Recommandation Explicable (`src/types/assignmentRecommendation.ts` — Phase 2B)

> **Statut : Aide à la décision de démonstration à valider par LEONI.** Les grilles pratiques restant en `BROUILLON`, une recommandation `COMPATIBLE` ne constitue jamais une habilitation ou qualification production LEONI.

### Exigence pratique configurable sur un poste (`WorkstationPracticalRequirement`)
Portée par `Workstation.exigencesPratiques` (sans jamais dupliquer la grille d'exercice dans le poste) :
- `id`, `exerciseFamily` (`TAPING` | `TERMINAL_INSERTION` | `ELECTRICAL_TEST`), `exerciseId?`, `versionGrilleAttendue?` ;
- `obligatoire` (`boolean`), `niveauMinimalRequis` (`CompetencyLevel`: `0 | 25 | 50 | 75 | 100`) ;
- `dureeValiditeMois?`, `exigeCoValidationQualite?` (indicateur documenté pour Phase 3) ;
- `criticite` (`'CRITIQUE' | 'STANDARD'`), `derogeable` (`boolean`), `exigerCoherencePoste?` (`boolean`), `commentaireAccompagnement?`.

### Statuts calculés par exigence (`PracticalRequirementStatus`) et globaux (`WorkstationRecommendationStatus`)
- **Par exigence :** `VALIDEE`, `INSUFFISANTE`, `NON_EVALUEE`, `EXPIREE`, `VERSION_GRILLE_INCOMPATIBLE`, `REVISION_EN_COURS`, `DONNEES_HISTORIQUES_UNIQUEMENT`.
- **Global poste :** `COMPATIBLE`, `COMPATIBLE_AVEC_ACCOMPAGNEMENT`, `NON_RECOMMANDE`, `DONNEES_INSUFFISANTES`.
- **Hiérarchie absolue :** Le statut métier prime toujours sur le score indicatif secondaire (`scoreIndicatif`, `null` si données manquantes). Une note théorique élevée ne compense jamais une compétence pratique manquante/insuffisante ; un besoin de production urgent (`besoinProduction.estDistinctDeCompatibilite: true`) ne contourne jamais une exigence critique.
- **Instantané d'affectation immuable (`AssignmentRecommendationSnapshot` — 23e collection) :** Persisté lors de chaque affectation (`assignRecruitToWorkstation`) avec `statutRecommandationAuMomentAffectation`, `estAffectationDerogatoire`, `motifDerogation`, `dataFingerprint`, `roleSimuleNonAuthentifie: true`, sans jamais créer de validation pratique automatique (`testPratiqueValide: true`, score fabriqué, `carreMagiquePointsConformes`, visa ou qualification).
- **Note de compatibilité temporaire sur les preuves d'audit (`AuditEvidenceBundle`) :** `QualificationEngine.bundleAuditEvidence` sépare explicitement `preuvesPratiquesStructurees`, `preuvesPratiquesHistoriques`, `roleValidations` et `decisionSnapshots`. Un rapport historique en `A_REVOIR` ou `ECHEC` n'est jamais compté comme preuve positive.

---

## 2.4 Qualification Production, Visas Formalisés & Instantanés de Décision (Phase 3A — Schéma v6, 26 collections)

Trois nouvelles collections persistées sont ajoutées en `v6` (migration additive et idempotente `v5 -> v6` avec sauvegarde préalable `leoni_qualitrack_migration_backup_v5`, checksums `CHK-V6-`, restauration rétrocompatible `v1.8 / v2 / v3 / v4 / v5 / v6`) :

1. **`roleValidations` (`RoleValidationRecord`) :** Trace chaque visa de démonstration non authentifié (`roleSimuleNonAuthentifie: true`, mention `« Visa de démonstration non authentifié »`, zéro PIN) lié à un objet (`PRACTICAL_ATTEMPT`, `CARRE_MAGIQUE`, `QUALIFICATION_DOSSIER`), une version et une empreinte déterministe (`empreinteDonneesValidees`). Toute modification ultérieure des données marque automatiquement les visas concernés `OBSOLETE` ; un refus (`REFUSE`) ou une révocation (`REVOQUE`) exige un motif explicite et conserve l'historique.
2. **`qualificationDecisionSnapshots` (`QualificationDecisionSnapshot`) :** Instantané immuable servant de **source unique** au passeport de qualification (Phase 3B), contenant uniquement le CIN masqué (`cinMasquee`, jamais de CIN complet, téléphone ou document sensible), la décision (`QUALIFIEE_PRODUCTION` | `NON_QUALIFIEE`), les visas associés, les preuves pratiques, le score réel Carré Magique, le taux AQL réel (sans valeur par défaut `98`), et une empreinte technique d'intégrité (`empreinteIntegriteTechnique`) accompagnée de sa mention explicite non-cryptographique (*ne constitue pas une signature électronique certifiée ni une preuve juridique*). Les réouvertures autorisées conservent l'instantané précédent intact et ouvrent une version `v2`, `v3`, etc. En **Phase 3B**, seuls des champs optionnels purement additifs d'affichage figé (`siteNom`, `periodeParcoursSnapshot`, détails figés des exercices pratiques et observations chronologiques réelles du Carré Magique) ont été ajoutés sur `QualificationDecisionSnapshot`, **sans aucune incrémentation de schéma (`v6`, 26 collections inchangées)** et avec rétrocompatibilité totale des instantanés `v6` antérieurs.
3. **`validationRightsHistory` (`ValidationRightsMatrixVersionRecord`) :** Historique versionné de la matrice des droits (`ValidationRightsMatrix` avec 10 actions métier pour `INITIAL` et `CRITIQUE`, statut `PROVISOIRE_A_VALIDER_LEONI`, `exigerRoleDistinctDesVisas`, protection contre la suppression silencieuse d'un visa obligatoire déjà utilisé).

## 2.5 Gestion Documentaire, Supports Versionnés & Stockage Binaire IndexedDB (Phase 4 — Schéma v7)

La Phase 4 fait évoluer le schéma de persistance de `v6` vers **`v7`** (migration additive et idempotente, 26 collections inchangées, sauvegarde brute préalable `leoni_qualitrack_migration_backup_v6`, checksums `CHK-V7-`, conservation strictement intacte des `QualificationDecisionSnapshot`) :

- **Stockage binaire séparé (`IBinaryDocumentStore` / `IndexedDbBinaryDocumentStore`) :**
  - Base IndexedDB locale `leoni_qualitrack_binary_docs_v1`, object store `documents`.
  - Clés techniques opaques (`bin-<uuid>`, aucun CIN ni nom de recrue dans la clé).
  - En cas d'échec ou d'indisponibilité d'IndexedDB, une erreur explicite (`BinaryStorageUnavailableError`) est remontée sans aucun repli vers `localStorage`/base64 et sans perte des champs de formulaire.
- **Métadonnées légères `RecruitDocument` (`localStorage`) :**
  - `binaryDocumentId?: string`, `stockageBinaireStatut?: 'DISPONIBLE_INDEXEDDB' | 'MIGRATION_EN_ATTENTE' | 'BINAIRE_ABSENT_APRES_RESTAURATION' | 'LEGACY_BASE64' | 'SANS_BINAIRE'`, `tailleOctets?: number`, `empreinteTechnique?: string`.
  - Aucun nouveau `data:...;base64` n'est écrit dans `apercuUrl`. Les anciens aperçus `base64` bénéficient d'une migration contrôlée `migrateLegacyBase64DocumentsToIndexedDb()` (écriture + vérification de relecture de taille avant nettoyage de `apercuUrl`, reprenable et idempotente en cas d'échec partiel).
- **Supports de formation versionnés (`TrainingContent`) :**
  - Champs Phase 4 : `version`, `statut` (`BROUILLON` | `PUBLIE` | `ARCHIVE`), `typeSupport` (`PDF` | `IMAGE` | `VIDEO` | `LIEN`), `sourceType` (`LOCAL_ASSET` | `BINARY_STORE` | `EXTERNAL_LINK`), `langue`, `titreEn`, `descriptionEn`, `datePublication`, `dateArchivage`, `auteurNom`, `auteurMatricule`, `binaryDocumentId`, `contenuDemonstration`, `remplaceContentId`, `historiqueVersions: TrainingContentVersionSnapshot[]`, `consultationsTechniques: TrainingContentTechnicalConsultation[]`.
  - Chaque nouvelle version conserve les versions antérieures intactes et ouvrables dans leur binaire/asset exact.
  - Les rôles `ADMIN`, `ADMINISTRATION` et `REFERENT_LEARNING` gèrent le cycle brouillon/publication/archivage/nouvelle version ; les autres rôles ne voient par défaut que les supports `PUBLIE`.
  - Une consultation technique (`estConsultationTechniqueUniquement: true`) ne valide jamais l'école, les jours de formation ou la qualification.
- **Validation stricte & honnêteté (`src/services/documentValidationService.ts`) :**
  - Validation par signature binaire (*magic bytes* : `%PDF-`, PNG, JPEG, WebP, MP4, WebM), rejet des fichiers vides, trop volumineux, contenus actifs (HTML, JS, SVG en pièce recrue) et URLs interdites (`javascript:`, `data:`, `vbscript:`).
  - Refus explicite des fichiers PowerPoint (`.ppt` / `.pptx`) sans conversion fictive (interface `IPowerPointToPdfConverter` uniquement).
  - Aucun antivirus n'est exécuté côté client (mention explicite dans l'interface ; antivirus serveur requis en production).
- **Snapshots JSON v7/v8 sans binaires :**
  - `DatabaseSnapshot.contientBinaires = false` : l'export JSON exclut les binaires IndexedDB et toute ancienne data URI base64.
  - À la restauration sur un poste sans les binaires IndexedDB correspondants, `SnapshotRestoreResult.missingBinaryDocumentsCount` recense les pièces concernées et les marque `BINAIRE_ABSENT_APRES_RESTAURATION`.

## 2.6 Employés en Poste, Matrice de Compétences & Cycles de Réévaluation (Phase 5 — Schéma v8, 32 collections)

La Phase 5 fait évoluer le schéma de persistance de `v7` vers **`v8`** (migration additive et idempotente, **32 collections**, sauvegarde brute préalable `leoni_qualitrack_migration_backup_v7`, checksums `CHK-V8-`, rétrocompatibilité snapshots `v1.8` à `v8`) en ajoutant **6 collections** dédiées aux employés en poste :

1. **`employees` (`Employee`) :** Domaine strictement distinct de `Recruit`. Identité minimale uniquement : `id`, `matricule` (unique), `identifiantNationalMasque?`, `nom`, `prenom`, `siteId`, `equipe`, `segment`, `ligne?`, `postePrincipalId`, `postesSecondairesIds`, `statut` (`ACTIF` | `ABSENT` | `MUTATION` | `SORTI`), `dateEntreePoste`, `recrueOrigineId?`, `estDonneeDemonstration?`. Aucun numéro de téléphone, adresse, date de naissance, document personnel ni CIN complet n'est stocké dans ce domaine.
2. **`competencyDefinitions` (`CompetencyDefinition`) :** Référentiel des compétences évaluables dans la matrice (`id`, `code`, `libelle`, `famillePratiqueAssociee?`, `grilleVersion`, `coValidationQualiteRequiseParDefaut`, `estActive`).
3. **`employeeCompetencyAssessments` (`EmployeeCompetencyAssessment`) :** Évaluations versionnées (`version`: `1, 2, ...`, `statut`: `CLOTUREE` | `ANNULEE`, aucun écrasement des versions clôturées), réutilisant `EvaluationValue` (`NON_EVALUE` strictement distinct de `0 %`, `25 %`, `50 %`, `75 %`, `100 %`), `grilleVersion`, `periodiciteMois`, `dateEvaluation`, `dateProchaineReevaluation`, co-validation Qualité éventuelle (`coValidationQualiteRequise`, `coValideParQualite`) et lien optionnel `sourcePracticalAttemptId` lors de la passerelle recrue qualifiée -> employé.
4. **`employeePosteQualifications` (`EmployeePosteQualification`) :** Qualification d'un employé sur un poste donné (`ACTIVE`, `A_REEVALUER`, `EXPIREE`, `SUSPENDUE`, `NON_QUALIFIE`). Distingue strictement l'évaluation de compétences (100 % seul ≠ `ACTIVE`) de la qualification active qui exige toutes les compétences requises valides et non expirées, une version de grille compatible, la co-validation Qualité si requise, les visas de démonstration et une décision humaine explicite. Porte une périodicité individuelle optionnelle (`periodiciteReevaluationMois?: 3 | 6 | 12`).
5. **`employmentAssignmentEvents` (`EmploymentAssignmentEvent`) :** Historique immuable des affectations et mobilités (`AFFECTATION_INITIALE`, `CHANGEMENT_POSTE`, `TRANSFERT_SITE`, `PASSERELLE_RECRUE`, `IMPORT_CSV_DEMO`, `CHANGEMENT_STATUT`). Un changement de poste conserve les compétences acquises mais ne transfère jamais automatiquement la qualification active de l'ancien poste.
6. **`employeeImportBatches` (`EmployeeImportBatch`) :** Historique et idempotence (`batchKey`) des imports CSV de démonstration (*« Import CSV de démonstration – aucune connexion SAP configurée »*).

### Règles d'échéance & préparation Phase 6 (`src/engine/employeeCompetencyEngine.ts`)
- **Périodicités autorisées :** `3`, `6` ou `12` mois (paramètres globaux `PERIODICITE_REEVALUATION_DEFAUT_MOIS = 12` et `SEUIL_BIENTOT_DUE_JOURS = 30`, mention provisoire à valider par RH Learning et Qualité).
- **Priorité de résolution :** `INDIVIDUELLE` > `POSTE` (`Workstation.periodiciteReevaluationMois`) > `GLOBALE`. Aucune règle automatique inventée à partir de la criticité.
- **Calcul calendaire UTC (`YYYY-MM-DD`) :** Addition de mois avec règle de fin de mois (`2026-01-31 + 3 mois -> 2026-04-30`) et gestion des années bissextiles (`2024-02-29 + 12 mois -> 2025-02-28`, `2023-11-30 + 3 mois -> 2024-02-29`).
- **Statuts d'échéance (`DueDateStatus`) :** `A_VENIR` (`joursRestants > seuil`), `BIENTOT_DUE` (`0 <= joursRestants <= seuil`), `EN_RETARD` (`-15 <= joursRestants < 0`, ou jusqu'à la fenêtre de grâce), `EXPIREE` (au-delà), `NON_PLANIFIEE` (aucune date).
- **Préparation Phase 6 (Phase 5) :** `buildPhase6DueDateCandidates()` produit des objets structurés `Phase6DueDateCandidate` (type `QUALIFICATION_POSTE` ou `COMPETENCE`, `employeeId`, `matricule`, `siteId`, `equipe`, `workstationId?`, `competencyId?`, `dateEcheance`, `statutEcheance`, `joursRestants`, `periodiciteMois`, `sourcePeriodicite`) consommés par le moteur Phase 6.

## 2.7 Centre d'Alertes Internes avant Échéance (Phase 6 — Schéma v9, 34 collections)

La Phase 6 fait évoluer le schéma de persistance de `v8` vers **`v9`** (migration additive et idempotente, **34 collections**, sauvegarde brute préalable `leoni_qualitrack_migration_backup_v8`, checksums `CHK-V9-`, rétrocompatibilité snapshots `v1.8` à `v9`) en ajoutant **2 collections** :

1. **`alertRules` (`AlertRule`) :** 3 règles provisoires versionnées (`RULE-REQ-90J`, `RULE-EMP-QUAL-POSTE`, `RULE-EMP-COMPETENCE`, statut `PROVISOIRE_A_VALIDER_LEONI`, jalons par défaut `[30, 15, 7]`, seuil retard `1` jour, rôles destinataires simulés, périmètre `SITE | EQUIPE | SEGMENT | GLOBAL`). Toute modification incrémente `version` et conserve le `ruleVersion` sur les alertes historiques.
2. **`competencyAlerts` (`CompetencyAlert`) :** Alertes internes persistées avec clé fonctionnelle déterministe (`targetType::targetId::dueDate::J-offsetDays::cv-cycleVersion`), empreinte structurelle `sourceFingerprint` (excluant commentaires et filtres UI), dates métier `YYYY-MM-DD` calculées en UTC pur (`dueDate`, `scheduledNotificationDate`, `lastEvaluatedReferenceDateYmd`), sévérités (`INFO`, `WARNING`, `DUE`, `OVERDUE`), cycle de vie (`ACTIVE`, `ACKNOWLEDGED`, `RESOLVED`, `CANCELLED`) et journal append-only `history: AlertEventRecord[]`.
- **Aucune génération rétroactive massive à la migration `v8 -> v9` :** `competencyAlerts` démarre à `[]` et se synchronise de manière explicite (ouverture du centre, bouton « Recalculer les alertes », ou après enregistrement d'une évaluation/qualification/mobilité/requalification 90J/modification de règle).
- **Zéro e-mail & zéro mutation des qualifications :** `LocalInAppNotificationService` (`src/services/notificationDeliveryService.ts`) fonctionne exclusivement en mode in-app (`emailSent: false`, `networkCallPerformed: false`). Aucune alerte ni action sur une alerte ne modifie les qualifications, compétences ou dates d'échéance sources.

## 2.8 Adaptateur CSV SAP Local, Lots & Réconciliation Matricules (Phase 7 — Schéma v10, 35 collections)

La Phase 7 fait évoluer le schéma de persistance de `v9` vers **`v10`** (migration additive et idempotente, **35 collections**, sauvegarde brute préalable `leoni_qualitrack_migration_backup_v9`, checksums `CHK-V10-`, rétrocompatibilité snapshots `v1.8` à `v10` avec avertissement explicite lorsque `sapCsvBatches` est absent d'une archive antérieure) en ajoutant **1 collection** et un champ d'historique optionnel sur `Recruit` :

1. **`sapCsvBatches` (`SapCsvBatch`) :** Traçabilité complète des lots locaux d'export (`EXPORT_RECRUES`) et d'import de réconciliation (`IMPORT_MATRICULES`) : `id`, `type`, `dateTraitement`, `auteurMatricule`, `auteurNom`, `auteurRole`, `siteCode`, `nomFichier`, `empreinteContenu` (détection déterministe des rejeux insensible au BOM et à CRLF/LF), `delimiter`, compteurs (`nombreLignesTotal`, `nombreValides`, `nombreInchangees`, `nombreRejetees`, `nombreConflits`, `nombreAvertissements`), `erreursParLigne` (avec `cinMasque` uniquement — **jamais de CIN complet**), `statutLot` (`TRAITE` | `PARTIELLEMENT_TRAITE` | `REJETE` | `RECONCILIE`), `statutLibelleLocal` (libellés strictement locaux, jamais « synchronisation SAP réussie »), `estRejeu`, `lotOriginalId?`, `lotsLiesIds`, `recruesAffecteesIds`, `mentionDemonstration`.
2. **`Recruit.historiqueMatriculesSAP?: RecruitMatriculeHistoryEntry[]` :** Journal append-only des attributions initiales et remplacements explicites de matricules après résolution humaine motivée d'un conflit (`ancienMatricule`, `nouveauMatricule`, `typeAction`, `motif`, `lotId`, `auteur*`).
- **Stratégie CSV & protection injection de formules (`src/utils/csvUtils.ts`) :** Parseur RFC 4180 strict sans `line.split`, gestion BOM UTF-8, CRLF/LF, guillemets échappés `""`, champs multilignes, trim hors guillemets / espaces préservés dans guillemets, taille max (`2 Mo` par défaut). À l'export, toute cellule texte commençant (après éventuels espaces) par `=`, `+`, `-`, `@` est préfixée par `'` (sauf dates ISO `YYYY-MM-DD`, nombres purs et identifiants structurés `CIN`/`Matricule`), les CIN sont masqués automatiquement si le rôle simulé n'est pas habilité (`ADMIN`, `ADMINISTRATION`, `DRH_DIRECTION`, `REFERENT_LEARNING`), et aucune pièce jointe/base64 n'est exportée.
- **Zéro connexion SAP directe :** *« Adaptateur CSV de démonstration – aucune connexion directe à SAP configurée. »* Aucun appel réseau ni endpoint SAP fictif.

---

## 3. Registre d'Audit Local (`AuditLog`)

Journal local stocké dans `localStorage` (schéma v10). Dans le prototype, il est conçu en ajout applicatif mais **n'est pas infalsifiable** (modifiable dans le navigateur) et ne remplace pas un journal serveur immuable. Les nouveaux messages `details` évitent d'exposer des CIN complets en clair (utilisation d'identifiants internes ou CIN masqués) :
- `id` : Identifiant unique de l'événement d'audit.
- `dateAction` : Horodatage ISO client.
- `auteurMatricule` : Matricule du profil simulé.
- `auteurNom` : Prénom et nom du profil simulé.
- `auteurRole` : Rôle simulé (`Simulation de rôle` — non authentifié).
- `action` : Code d'action (`CREATION_DOSSIER`, `VALIDATION_ECOLE`, `DEROGATION_AFFECTATION`, `CONSULTATION_DONNEES_SENSIBLES`, `ARCHIVAGE_RECRUE`, etc.).
- `entite` / `entiteId` : Ressource concernée.
- `details` : Description factuelle de l'opération sans données personnelles sensibles inutiles.
- `estDerogation` : `true` si l'action a nécessité une dérogation.
- `motifDerogation` : Justification saisie.
