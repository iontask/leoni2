# Guide d’Administration du Paramétrage Central — LEONI QualiTrack

Ce guide s'adresse aux profils **Référent Formation & Learning** et **Administrateur Système** pour la gestion des paramètres directeurs du système.

---

## 1. Principes de Gouvernance du Paramétrage

1. **Aucun paramètre en dur dans le code :** Toutes les durées, seuils de notes, barèmes de points et règles d'accès proviennent de la table `SystemParameter`.
2. **Versionnage immuable :** Chaque modification incrémente le numéro de version (`version + 1`) et archive la version antérieure.
3. **Traçabilité stricte :** La modification d'un paramètre exige obligatoirement un **motif circonstancié** et l'identité du signataire (matricule et nom).
4. **Habilitation restreinte :** Seuls les rôles `REFERENT_LEARNING` et `ADMIN` disposent des droits d'écriture sur ce module.

---

## 2. Référentiel des Paramètres Directeurs

| Clé Paramètre | Type | Valeur par Défaut | Catégorie | Description & Impact Système |
| :--- | :--- | :--- | :--- | :--- |
| `DUREE_ECOLE_JOURS` | Nombre | `5` | FORMATION | Durée standard du cycle école de câblage (jours). Conditionne le déverrouillage de l'affectation. |
| `DUREE_POSTE_JOURS` | Nombre | `28` | QUALIFICATION | Durée requise pour le suivi au poste avant éligibilité à la validation finale. |
| `NOTE_MIN_REUSSITE_ECOLE` | Nombre | `14` | EVALUATION | Seuil minimal de note théorique/pratique sur 20 pour valider l'école de câblage. |
| `NOTE_MIN_POSTE_CRITIQUE` | Nombre | `16` | QUALIFICATION | Note minimale sur 20 exigée pour autoriser l'affectation à un poste critique. |
| `SEUIL_CARRE_MAGIQUE_POINTS` | Nombre | `14` | QUALIFICATION | *(Hérité /16)* Seuil historique conservé pour compatibilité des anciennes données avant migration vers l'échelle graduée. |
| `POINTS_TOTAL_CARRE_MAGIQUE`| Nombre | `16` | QUALIFICATION | *(Hérité /16)* Référence historique du nombre de points sur 16 conservée pour compatibilité. |
| `NIVEAU_MIN_CRITERE_BLOQUANT_CM` | Nombre (`0/25/50/75/100`) | `100` | EVALUATION | **Hypothèse de démonstration à valider par LEONI (RH Learning & Qualité) :** niveau minimal requis pour qu'un critère bloquant du Carré Magique soit jugé conforme. Avec `100`, un critère bloquant évalué à `75 %` reste non conforme et bloque la proposition autonome. |
| `ECHELLE_EVALUATION_CARRE_MAGIQUE_VERSION` | Texte | `LEONI_5_LEVELS_DRAFT_V1` | EVALUATION | Identifiant de l'**échelle provisoire à valider par LEONI** (`0 / 25 / 50 / 75 / 100 %` + `NON_EVALUE`). Libellés FR/EN/AR centralisés dans `src/types/evaluationScale.ts`. |
| `SEUIL_MIN_CRITERE_CRITIQUE_EX_PRATIQUE` | Nombre (`0/25/50/75/100`) | `100` | EVALUATION | **Hypothèse provisoire Phase 2A à valider par LEONI :** niveau minimal par défaut exigé sur les critères critiques des exercices pratiques structurés (`TAPING`, `TERMINAL_INSERTION`, `ELECTRICAL_TEST`). |
| `EXERCICES_PRATIQUES_MODELE_VERSION` | Texte | `LEONI_PRACTICAL_EXERCISES_DRAFT_V1` | EVALUATION | Identifiant de version du modèle d'exercices pratiques structurés (grilles initiales en statut `BROUILLON` à valider par LEONI avant usage officiel). |
| `RECOMMANDATION_MODELE_VERSION` | Texte | `LEONI_ASSIGNMENT_REC_DRAFT_V1` | AFFECTATION | Identifiant de version du moteur de recommandation explicable (Phase 2B — aide à la décision de démonstration à valider par LEONI). |
| `POIDS_RECOMMANDATION_PRATIQUE` | Nombre | `0.60` | AFFECTATION | **Pondération provisoire à valider par LEONI :** poids indicatif des exercices pratiques structurés dans le score secondaire (uniquement informatif, jamais prioritaire sur le statut de conformité). |
| `POIDS_RECOMMANDATION_THEORIE` | Nombre | `0.25` | AFFECTATION | **Pondération provisoire à valider par LEONI :** poids indicatif de la note théorique école dans le score secondaire (ne compense jamais une exigence pratique manquante/insuffisante). |
| `POIDS_RECOMMANDATION_ASSIDUITE` | Nombre | `0.15` | AFFECTATION | **Pondération provisoire à valider par LEONI :** poids indicatif de l'assiduité école dans le score secondaire. |
| `VALIDITE_EXERCICE_PRATIQUE_DEFAUT_MOIS` | Nombre | `6` | AFFECTATION | **Hypothèse provisoire à valider par LEONI :** durée de validité par défaut (en mois) d'une tentative pratique clôturée lorsqu'aucune durée spécifique n'est définie sur l'exigence du poste. |
| `SEUIL_MAX_DEFAUTS_JOUR` | Nombre | `4` | QUALIFICATION | Seuil journalier de défauts. Tout dépassement (> 4) bloque l'autonomie et impose une prolongation. |
| `DELAI_REQUALIFICATION_JOURS`| Nombre | `90` | QUALIFICATION | Périodicité avant déclenchement automatique de la fiche de requalification (Carré Fermé). |
| `DUREE_CONSERVATION_DOCUMENTS_SENSIBLES_MOIS` | Nombre | `60` | SECURITE | Durée de rétention de référence pour les pièces sensibles (prototype : ne pas importer de documents réels). |
| `REGLE_RAPPROCHEMENT_DEFAUT` | Texte | `CONSERVER_HISTORIQUE_ET_NOUVEAU_MATRICULE` | SECURITE | Règle appliquée en cas de réembauche ou de transfert multisite d'un opérateur. |

### Hypothèses métier restant à arbitrer par LEONI (RH Learning & Qualité)
1. **Libellés officiels des 5 niveaux** (`0 / 25 / 50 / 75 / 100 %`) dans les 3 langues (FR / EN / AR).
2. **Niveau minimal requis sur critères bloquants / critiques** (`100 %` par défaut en hypothèse de démonstration — uniforme ou différencié par critère / famille de poste ?).
3. **Seuils de décision proposée** (`≥ 90 %` Autonome, `80–89 %` Suivi renforcé, `70–79 %` Formation ciblée, `< 70 %` Non validé / Prolongation) avec la nouvelle granularité 25/50/75 %.
4. **Règle de progression inter-phases** (exigence actuelle : 100 % sur la phase précédente pour déverrouiller la suivante).
5. **Validation officielle des grilles d'exercices pratiques (`BROUILLON -> ACTIF`) :** critères exacts, pondérations éventuelles, seuils de réussite, durées de validité (`dateExpiration` / `VALIDITE_EXERCICE_PRATIQUE_DEFAUT_MOIS`) et exigences de co-validation Qualité pour `TAPING`, `TERMINAL_INSERTION` et `ELECTRICAL_TEST`.
6. **Matrice officielle des exigences pratiques par poste (Phase 2B) :** quelles familles d'exercices sont obligatoires ou optionnelles par famille de poste, quel niveau minimal requis (`75 %` / `100 %`), quelles exigences sont strictement non dérogeables (`derogeable: false`, ex. tests électriques), si la cohérence `workstationId` doit être imposée, et la formule/pondération indicative (`0,60 / 0,25 / 0,15`) du score secondaire.
7. **Gouvernance Phase 3A (qualification production & visas) :** liste officielle des rôles autorisés pour chacune des 10 actions de validation (`INITIAL` vs `CRITIQUE`), périmètre exact de la séparation des rôles (`exigerRoleDistinctDesVisas`, activé par défaut sur `CRITIQUE` uniquement), seuil minimal AQL (`98 %` par défaut), exigences de co-validation Qualité par poste/exercice, et politique de traitement des qualifications historiques migrées.

---

## 3. Matrice Versionnée des Droits de Validation & Dérogations (Phase 3A — `PROVISOIRE_A_VALIDER_LEONI`)

La matrice `ValidationRightsMatrix` est désormais **versionnée** (`versionMatrice`, historique consigné dans `validationRightsHistory`) et couvre **10 actions métier** distinctes pour `INITIAL` et `CRITIQUE` (tous les visas étant des **visas de démonstration non authentifiés** sans PIN) :

| Action (`ValidationActionType`) | Obligatoire (`INITIAL` / `CRITIQUE`) | Rôles par défaut (hypothèse démo) |
| :--- | :--- | :--- |
| `VALIDATION_PRATIQUE_FORMATEUR` | Oui / Oui | `FORMATEUR_ECOLE`, `FORMATEUR_TERRAIN`, `REFERENT_LEARNING`, `ADMIN` |
| `CO_VALIDATION_PRATIQUE_QUALITE` | Optionnel / Oui (selon poste) | `QUALITE`, `ADMIN` |
| `VISA_FORMATEUR_CARRE_MAGIQUE` | Oui / Oui | `FORMATEUR_TERRAIN`, `REFERENT_LEARNING`, `ADMIN` |
| `VISA_SHIFT_LEADER` | Oui / Oui | `SHIFT_LEADER`, `RESPONSABLE_PRODUCTION`, `ADMIN` |
| `VISA_PRODUCTION_RFM` | Oui / Oui | `RESPONSABLE_PRODUCTION`, `ADMIN` |
| `VISA_QUALITE_FINAL` | Oui / Oui | `QUALITE`, `ADMIN` |
| `DECISION_FINALE_QUALIFICATION` | Oui / Oui (`exigerRoleDistinctDesVisas: true` sur `CRITIQUE`) | `RESPONSABLE_PRODUCTION`, `QUALITE`, `ADMIN` |
| `REOUVERTURE_QUALIFICATION` | Non / Non (motif obligatoire) | `RESPONSABLE_PRODUCTION`, `QUALITE`, `REFERENT_LEARNING`, `ADMIN` |
| `REVOCATION_VISA` | Non / Non (motif obligatoire, historique conservé) | `QUALITE`, `RESPONSABLE_PRODUCTION`, `ADMIN` |
| `DEROGATION_QUALIFICATION` | Non / Non (strictement limitée aux écarts dérogeables) | `RESPONSABLE_PRODUCTION`, `QUALITE`, `REFERENT_LEARNING` (`INITIAL`), `ADMIN` |

> **Protection contre la régression :** la désactivation d'un visa obligatoire déjà utilisé dans le référentiel est bloquée par défaut sauf confirmation explicite et traçable en audit.
> **Consultation Données Sensibles :** contrôle UI simulé uniquement — nécessite une authentification et un RBAC serveur réel en production ; ne pas importer de documents personnels réels.
