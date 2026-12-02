# Checklist de Recette Visuelle et Manuelle — LEONI QualiTrack

> **Avertissement important :** Aucune case ci-dessous n’est cochée par défaut. Chaque contrôle doit être exécuté manuellement dans un navigateur réel (desktop et tablette) par un testeur humain, avec date, environnement et preuve à l’appui.
>
> **Préparation recommandée :** restaurer `docs/demo/demo_scenario_snapshot_v10.json` via **Audit & Sauvegardes** et garder à portée `docs/demo/demo_sap_reconciliation.csv` et `docs/demo/demo_recruits_import.csv`.

---

## Légende des colonnes

- **Case :** `[ ]` non exécuté (à cocher uniquement après vérification dans un navigateur réel).
- **Résultat :** `À faire` / `OK` / `NOK` / `Bloqué`.
- **Gravité :** `Critique` / `Majeure` / `Mineure` / `N/A`.
- **Statut :** `À réaliser` / `Validé` / `À corriger` / `Corrigé & retesté`.

---

## 1. Environnements Navigateurs & Appareils

| Case | Contrôle à réaliser | Date | Navigateur / Appareil | Résultat | Capture / Preuve | Anomalie | Gravité | Statut |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ ] | Ouverture `http://127.0.0.1:3000` sans erreur console bloquante sur **Google Chrome desktop** (≥ 1280×800) | | | À faire | | | | À réaliser |
| [ ] | Ouverture `http://127.0.0.1:3000` sans erreur console bloquante sur **Microsoft Edge desktop** (≥ 1280×800) | | | À faire | | | | À réaliser |
| [ ] | Parcours complet sur **tablette tactile** (iPad / Android ou émulation tactile 768×1024 et 1024×768) : défilement fluide, aucun débordement horizontal bloquant | | | À faire | | | | À réaliser |
| [ ] | Vérification des onglets réseau DevTools : bundle initial chargé sans `pdfjs-dist` ; téléchargement du chunk PDF uniquement lors de l’ouverture d’un PDF | | | À faire | | | | À réaliser |

---

## 2. Langues (FR / EN / AR) & Direction RTL

| Case | Contrôle à réaliser | Date | Navigateur / Appareil | Résultat | Capture / Preuve | Anomalie | Gravité | Statut |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ ] | Affichage **Français (FR)** sur les 10 modules : aucun texte tronqué, aucun libellé manquant | | | À faire | | | | À réaliser |
| [ ] | Bascule **Anglais (EN)** sur les 10 modules et modales : cohérence terminologique, aucun texte résiduel incohérent | | | À faire | | | | À réaliser |
| [ ] | Bascule **Arabe (AR / RTL)** : direction `dir="rtl"` appliquée, alignement barre latérale, tableaux, modales, badges et boutons | | | À faire | | | | À réaliser |
| [ ] | Vérification RTL sur les dates, pourcentages, CIN masqués et boutons de fermeture de modale | | | À faire | | | | À réaliser |

---

## 3. Revue Visuelle des 10 Modules

| Case | Contrôle à réaliser | Date | Navigateur / Appareil | Résultat | Capture / Preuve | Anomalie | Gravité | Statut |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ ] | **1. Nouvelles Recrues** : recherche, filtres, pagination, `TabletRecruitForm`, import CSV (`demo_recruits_import.csv`), fiche détail recrue, masquage CIN selon rôle simulé | | | À faire | | | | À réaliser |
| [ ] | **2. École de Câblage (5j)** : groupes, assiduité, passation, décision école (vérifier saisie explicite `0/20` conservée), supports de formation, 3 familles d’exercices pratiques (`BROUILLON`) | | | À faire | | | | À réaliser |
| [ ] | **3. Affectation & Postes** : catalogue postes, besoins production, recommandation explicable (`DONNEES_INSUFFISANTES` sur `RAMI-DEMO Salma`), instantané d’affectation | | | À faire | | | | À réaliser |
| [ ] | **4. Suivi au Poste (28j)** : tableau formateur du jour, fiche Carré Magique graduée (`NON_EVALUE` / `0` / `25` / `50` / `75` / `100 %`), critères bloquants, canevas officiel | | | À faire | | | | À réaliser |
| [ ] | **5. Qualification & Passeport** : séparation parcours vs qualification production, visas de démonstration non authentifiés, décision finale (`MANSOUR-DEMO Youssef`), refus + plan d’action (`BENNIS-DEMO Rachid`), dérogation (`SABRI-DEMO Imane`) | | | À faire | | | | À réaliser |
| [ ] | **6. Employés en poste & Matrice** : liste employés, matrice compétences (`NON_EVALUE` ≠ `0 %`), fiche détail, mobilité sans transfert automatique, périodicités 3/6/12 mois | | | À faire | | | | À réaliser |
| [ ] | **7. Centre d’Alertes** : filtres site/gravité/statut, échéances à venir / dues / en retard + J+90 recrue, acquittement/traitement, absence de toute promesse d’e-mail | | | À faire | | | | À réaliser |
| [ ] | **8. Indicateurs (Metrics)** : vues Direction / Production / Formateur, modale drilldown (vérifier CIN masqué pour `FORMATEUR_TERRAIN`) | | | À faire | | | | À réaliser |
| [ ] | **9. Paramétrage** : consultation/modification d’un paramètre métier, journalisation immédiate | | | À faire | | | | À réaliser |
| [ ] | **10. Audit & Sauvegardes** : consultation du journal local, mention schéma v10 / 35 collections, export et restauration de snapshot JSON, réinitialisation via boîte de dialogue React (sans `window.confirm`) | | | À faire | | | | À réaliser |

---

## 4. Passeport de Qualification & Impression A4

| Case | Contrôle à réaliser | Date | Navigateur / Appareil | Résultat | Capture / Preuve | Anomalie | Gravité | Statut |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ ] | Impression **A4 portrait** (`window.print()`) du Passeport de `TAZI-DEMO Meriem` : marges propres, aucun élément de navigation/overlay parasite | | | À faire | | | | À réaliser |
| [ ] | Impression **A4 paysage** (`window.print()`) du Passeport et du Canevas Officiel : tableaux lisibles, aucune colonne coupée | | | À faire | | | | À réaliser |
| [ ] | Rendu **multipage** (sauts de page propres, en-têtes/blocs non coupés au milieu d’un tableau) | | | À faire | | | | À réaliser |
| [ ] | Rendu **noir et blanc / niveaux de gris** : badges de statut, mentions de démonstration et courbe d’apprentissage restent lisibles sans la couleur | | | À faire | | | | À réaliser |
| [ ] | Impression du Passeport en **AR / RTL** : sens de lecture, tableaux et libellés correctement alignés | | | À faire | | | | À réaliser |
| [ ] | **Invariance passeport historique** : consulter le Passeport v1 de `TAZI-DEMO Meriem`, modifier ensuite le taux AQL ou un champ sur sa fiche recrue vivante, puis rouvrir le Passeport v1 → les scores et données figés dans le Passeport v1 ne changent pas (bandeau informatif d’évolution hors impression uniquement) | | | À faire | | | | À réaliser |

---

## 5. Documents PDF, IndexedDB & Snapshots sans Binaire

| Case | Contrôle à réaliser | Date | Navigateur / Appareil | Résultat | Capture / Preuve | Anomalie | Gravité | Statut |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ ] | Consultation d’un **PDF multipage** (`demo-j1-accueil-securite.pdf` ou PDF déposé) : rendu net, pagination page suivante/précédente, **zoom** (+/- / 100 %), **rotation** (90°), filigrane de démonstration visible | | | À faire | | | | À réaliser |
| [ ] | Dépôt d’un fichier PDF réel sur une fiche recrue (`ADMINISTRATION`), vérification ouverture dans la visionneuse, puis **rechargement complet de la page (`F5`)** → le PDF reste ouvrable depuis **IndexedDB** | | | À faire | | | | À réaliser |
| [ ] | Contrôle RBAC simulé sur pièce RH sensible (CNI) : ouverture autorisée sous `ADMINISTRATION`, refusée sous `FORMATEUR_TERRAIN` | | | À faire | | | | À réaliser |
| [ ] | **Snapshot sans binaire** : exporter un snapshot JSON v10 après dépôt d’un PDF, vérifier que le fichier JSON ne contient aucun `data:...;base64,`, vider IndexedDB (ou ouvrir une fenêtre privée vierge), restaurer le snapshot → la pièce apparaît en état honnête `BINAIRE_ABSENT_APRES_RESTAURATION` sans crash | | | À faire | | | | À réaliser |

---

## 6. Matrice Employés, Alertes & Liens Profonds

| Case | Contrôle à réaliser | Date | Navigateur / Appareil | Résultat | Capture / Preuve | Anomalie | Gravité | Statut |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ ] | **Matrice employés** : lisibilité des lignes/colonnes, filtrage par équipe/poste/statut, distinction visuelle entre `NON_EVALUE` et `0 %` (`L-EMP-1004`), badge co-validation en attente (`L-EMP-1005`) | | | À faire | | | | À réaliser |
| [ ] | **Alertes et liens profonds** : depuis **Centre d’Alertes**, cliquer sur une alerte employé (`L-EMP-1003` en retard ou `L-EMP-1006` due) → ouverture directe du module Employés sur la bonne fiche ; cliquer sur l’alerte J+90 de `TAZI-DEMO Meriem` → ouverture directe de sa fiche recrue | | | À faire | | | | À réaliser |

---

## 7. Liaison SAP CSV & Ouverture Excel / LibreOffice

| Case | Contrôle à réaliser | Date | Navigateur / Appareil | Résultat | Capture / Preuve | Anomalie | Gravité | Statut |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ ] | Import de `docs/demo/demo_sap_reconciliation.csv` dans **Liaison SAP CSV** : prévisualisation affiche **2 valides**, **1 conflit**, **2 erreurs** ; application des 2 valides ; second import du même fichier reconnu comme **rejeu idempotent** (`0` écriture) | | | À faire | | | | À réaliser |
| [ ] | Export CSV (SAP en attente, matrice employés ou liste recrues) ouvert dans **Microsoft Excel** et **LibreOffice Calc** : encodage UTF-8 (accents FR préservés), colonnes séparées correctement, aucune formule interprétée (protection anti-CSV injection) | | | À faire | | | | À réaliser |

---

## 8. Tour de Démonstration, Accessibilité Clavier & Ergonomie Tactile

| Case | Contrôle à réaliser | Date | Navigateur / Appareil | Résultat | Capture / Preuve | Anomalie | Gravité | Statut |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| [ ] | **Tour de démonstration guidé** : lancement, navigation Suivant/Précédent sur toutes les étapes, ciblage correct des éléments `data-demo-target`, fermeture propre, aucune promesse trompeuse affichée | | | À faire | | | | À réaliser |
| [ ] | **Navigation clavier & focus** : parcours `Tab` / `Shift+Tab` / `Entrée` / `Échap` dans la barre latérale, formulaires et modales (focus visible, fermeture `Échap` fonctionnelle sur les visionneuses/modales) | | | À faire | | | | À réaliser |
| [ ] | **Contrastes** : lisibilité des textes secondaires, badges de statut, alertes et boutons désactivés (vérification visuelle + outil contraste navigateur) | | | À faire | | | | À réaliser |
| [ ] | **Cibles tactiles** : boutons d’action principaux, sélecteurs et formulaires utilisables confortablement au doigt (hauteur minimale confortable ~44–48 px sur tablette) | | | À faire | | | | À réaliser |
