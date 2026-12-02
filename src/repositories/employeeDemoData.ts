/**
 * LEONI QualiTrack - Référentiel de compétences & Jeu synthétique de démonstration (Phase 5)
 *
 * IMPORTANT :
 * - Données synthétiques restreintes (5 employés fictifs), TOUTES marquées `estDonneeDemonstration: true`.
 * - Aucune donnée personnelle sensible inutile (aucun téléphone, aucune adresse, aucune date de naissance,
 *   aucun document personnel, aucun CIN complet).
 * - Aucun grand historique fictif fabriqué : juste les cas représentatifs nécessaires pour inspecter
 *   la matrice (NON_EVALUE vs 0 %, compétence expirée, co-validation en attente, qualification active,
 *   échéance bientôt due / en retard, changement de poste).
 * - Les périodicités et compétences par poste sont provisoires et configurables par l'utilisateur.
 */

import {
  CompetencyDefinition,
  EMPLOYEE_COMPETENCY_REFERENTIAL_VERSION,
  Employee,
  EmployeeCompetencyAssessment,
  EmployeePosteQualification,
  EmploymentAssignmentEvent,
  ReevaluationPeriodicityMonths,
  WorkstationCompetencyRequirement
} from '../types/employees';
import { EVALUATION_SCALE_VERSION } from '../types/evaluationScale';
import { DEMO_VISA_NOTICE } from '../types/qualification';

const DEMO_REFERENTIAL_DISCLAIMER = {
  fr: 'Référentiel de compétences de démonstration (version provisoire) — à valider par RH Learning et Qualité LEONI.',
  en: 'Demonstration competency referential (provisional version) — pending LEONI HR Learning & Quality validation.',
  ar: 'مرجعية كفاءات تجريبية (نسخة مؤقتة) — بانتظار مصادقة الموارد البشرية والجودة في ليوني.'
};

export const INITIAL_COMPETENCY_DEFINITIONS: CompetencyDefinition[] = [
  {
    id: 'comp-terminal-ins',
    code: 'COMP-INS-01',
    famille: 'TERMINAL_INSERTION',
    libelle: {
      fr: 'Insertion bornes & Pull-Test',
      en: 'Terminal Insertion & Pull-Test',
      ar: 'إدخال المرابط واختبار السحب'
    },
    description: {
      fr: 'Identification cavité/couleur, insertion axiale franche, contrôle verrouillage et test de traction unitaire.',
      en: 'Cavity/color identification, axial terminal insertion, lock verification, and single-wire pull-test.',
      ar: 'تحديد التجويف واللون، الإدخال المحوري، التحقق من القفل واختبار السحب.'
    },
    exerciseId: 'ex-terminal-ins-01',
    practicalFamily: 'TERMINAL_INSERTION',
    version: '1.0.0-draft',
    statut: 'ACTIF',
    estReferentielDemonstration: true,
    mentionValidationMetier: DEMO_REFERENTIAL_DISCLAIMER,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-01T08:00:00Z'
  },
  {
    id: 'comp-taping-std',
    code: 'COMP-TAP-01',
    famille: 'TAPING',
    libelle: {
      fr: 'Enrubannage & Bandage faisceau',
      en: 'Harness Taping & Wrapping',
      ar: 'لف وتضميد حزم الأسلاك'
    },
    description: {
      fr: 'Régularité du pas de recouvrement, tension maîtrisée du ruban et protection des dérivations sans fil pincé.',
      en: 'Consistent overlap pitch, controlled tape tension, and branch protection without pinched wires.',
      ar: 'انتظام خطوة التغطية، شد متوازن للشريط وحماية التفرعات دون ضغط الأسلاك.'
    },
    exerciseId: 'ex-taping-01',
    practicalFamily: 'TAPING',
    version: '1.0.0-draft',
    statut: 'ACTIF',
    estReferentielDemonstration: true,
    mentionValidationMetier: DEMO_REFERENTIAL_DISCLAIMER,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-01T08:00:00Z'
  },
  {
    id: 'comp-elec-test',
    code: 'COMP-ELC-01',
    famille: 'ELECTRICAL_TEST',
    libelle: {
      fr: 'Contrôle électrique TNC / Bol',
      en: 'Electrical Testing (TNC / Bench)',
      ar: 'الاختبار الكهربائي ومنصة الفحص'
    },
    description: {
      fr: 'Préparation banc de test, raccordement sans déformation, lecture résultat OK/NOK et isolement défauts.',
      en: 'Test bench preparation, damage-free mating, OK/NOK result reading, and defect quarantine.',
      ar: 'تحضير منصة الاختبار، التوصيل الآمن، قراءة النتيجة وعزل العيوب.'
    },
    exerciseId: 'ex-elec-test-01',
    practicalFamily: 'ELECTRICAL_TEST',
    version: '1.0.0-draft',
    statut: 'ACTIF',
    estReferentielDemonstration: true,
    mentionValidationMetier: DEMO_REFERENTIAL_DISCLAIMER,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-01T08:00:00Z'
  },
  {
    id: 'comp-geom-ctrl',
    code: 'COMP-GEO-01',
    famille: 'GEOMETRIE_FINITION',
    libelle: {
      fr: 'Contrôle géométrique & gabarits',
      en: 'Dimensional & Jig Verification',
      ar: 'مراقبة الأبعاد والقوالب'
    },
    description: {
      fr: 'Vérification des longueurs de branches, positionnement agrafes et conformité 3D sur planche.',
      en: 'Branch length verification, clip positioning, and 3D dimensional conformity on jig board.',
      ar: 'التحقق من أطوال التفرعات، وضع المشابك والمطابقة الهندسية على اللوحة.'
    },
    version: '1.0.0-draft',
    statut: 'ACTIF',
    estReferentielDemonstration: true,
    mentionValidationMetier: DEMO_REFERENTIAL_DISCLAIMER,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-01T08:00:00Z'
  },
  {
    id: 'comp-crimp-komax',
    code: 'COMP-CRM-01',
    famille: 'PREPARATION_SERTISSAGE',
    libelle: {
      fr: 'Sertissage & contrôle hauteur (Crimp)',
      en: 'Crimping & Crimp Height Check',
      ar: 'كبس المرابط ومراقبة ارتفاع الكبس'
    },
    description: {
      fr: 'Réglage coupe/dénudage, contrôle hauteur de sertissage et absence de brins entaillés.',
      en: 'Cut/strip setup, crimp height measurement, and zero nicked copper strands.',
      ar: 'ضبط القطع والتجريد، قياس ارتفاع الكبس وضمان سلامة شعيرات النحاس.'
    },
    version: '1.0.0-draft',
    statut: 'ACTIF',
    estReferentielDemonstration: true,
    mentionValidationMetier: DEMO_REFERENTIAL_DISCLAIMER,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-01T08:00:00Z'
  },
  {
    id: 'comp-pack-log',
    code: 'COMP-CND-01',
    famille: 'CONDITIONNEMENT_QUALITE',
    libelle: {
      fr: 'Conditionnement & protection connecteurs',
      en: 'Packaging & Connector Protection',
      ar: 'التغليف وحماية الموصلات'
    },
    description: {
      fr: 'Respect rayons de courbure, pose capuchons de protection et traçabilité étiquette lot.',
      en: 'Bend radius compliance, protective cap placement, and batch label traceability.',
      ar: 'احترام نصف قطر الانحناء، وضع أغطية الحماية وتتبع ملصقات التغليف.'
    },
    version: '1.0.0-draft',
    statut: 'ACTIF',
    estReferentielDemonstration: true,
    mentionValidationMetier: DEMO_REFERENTIAL_DISCLAIMER,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-01T08:00:00Z'
  }
];

/**
 * Exigences provisoires de démonstration par poste pour le module Employés en poste.
 * Modifiables et configurables sans impacter le parcours Recrues (Phases 0–4).
 */
export function getDefaultDemoWorkstationCompetencyRequirements(
  workstationId: string
): WorkstationCompetencyRequirement[] {
  switch (workstationId) {
    case 'ws-01':
      return [
        {
          competencyId: 'comp-terminal-ins',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 75,
          obligatoire: true,
          coValidationQualiteRequise: false
        }
      ];
    case 'ws-02':
      return [
        {
          competencyId: 'comp-taping-std',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 75,
          obligatoire: true,
          coValidationQualiteRequise: false
        }
      ];
    case 'ws-03':
      return [
        {
          competencyId: 'comp-taping-std',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 75,
          obligatoire: true,
          coValidationQualiteRequise: false
        },
        {
          competencyId: 'comp-geom-ctrl',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 100,
          obligatoire: true,
          coValidationQualiteRequise: true
        }
      ];
    case 'ws-04':
      return [
        {
          competencyId: 'comp-terminal-ins',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 100,
          obligatoire: true,
          coValidationQualiteRequise: true
        },
        {
          competencyId: 'comp-elec-test',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 100,
          obligatoire: true,
          coValidationQualiteRequise: true
        }
      ];
    case 'ws-05':
      return [
        {
          competencyId: 'comp-elec-test',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 100,
          obligatoire: true,
          coValidationQualiteRequise: true
        }
      ];
    case 'ws-06':
      return [
        {
          competencyId: 'comp-pack-log',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 75,
          obligatoire: true,
          coValidationQualiteRequise: false
        }
      ];
    case 'ws-07':
      return [
        {
          competencyId: 'comp-crimp-komax',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 100,
          obligatoire: true,
          coValidationQualiteRequise: true
        },
        {
          competencyId: 'comp-terminal-ins',
          competencyVersionRequise: '1.0.0-draft',
          niveauMinimalRequis: 75,
          obligatoire: true,
          coValidationQualiteRequise: false
        }
      ];
    default:
      return [];
  }
}

/**
 * Périodicité provisoire initiale par poste (explicitement configurable 3/6/12 ;
 * aucune règle automatique fondée sur la criticité).
 */
export function getDefaultDemoWorkstationPeriodicity(
  workstationId: string
): ReevaluationPeriodicityMonths | undefined {
  switch (workstationId) {
    case 'ws-01':
      return 12;
    case 'ws-02':
      return 12;
    case 'ws-04':
      return 6;
    case 'ws-05':
      return 6;
    default:
      return undefined; // Hérite de la valeur globale provisoire (12 mois)
  }
}

export const INITIAL_DEMO_EMPLOYEES: Employee[] = [
  {
    id: 'emp-demo-01',
    matricule: 'L-EMP-1001',
    identifiantNationalMasque: 'BK••••14',
    nom: 'EL FASSI',
    prenom: 'Khadija',
    siteId: 'site-bsk',
    equipe: 'Équipe Matin',
    segment: 'Faisceau Habitacle',
    ligne: 'Ligne 1',
    postePrincipalId: 'ws-01',
    statut: 'ACTIF',
    dateEntree: '2025-03-10',
    sourceDonnee: 'MANUEL',
    dateDebutPoste: '2025-04-15',
    estDonneeDemonstration: true,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-15T08:00:00Z',
    version: 1
  },
  {
    id: 'emp-demo-02',
    matricule: 'L-EMP-1002',
    identifiantNationalMasque: 'BK••••38',
    nom: 'BENNANI',
    prenom: 'Yassine',
    siteId: 'site-bsk',
    equipe: 'Équipe Matin',
    segment: 'Faisceau Habitacle',
    ligne: 'Ligne 3',
    postePrincipalId: 'ws-05',
    statut: 'ACTIF',
    dateEntree: '2024-09-02',
    sourceDonnee: 'MANUEL',
    dateDebutPoste: '2025-05-10',
    estDonneeDemonstration: true,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-15T08:00:00Z',
    version: 1
  },
  {
    id: 'emp-demo-03',
    matricule: 'L-EMP-1003',
    identifiantNationalMasque: 'BJ••••72',
    nom: 'OUAHBI',
    prenom: 'Meryem',
    siteId: 'site-bsk',
    equipe: 'Équipe Après-midi',
    segment: 'Faisceau Moteur',
    ligne: 'Ligne 2',
    postePrincipalId: 'ws-02',
    statut: 'ACTIF',
    dateEntree: '2025-01-15',
    sourceDonnee: 'IMPORT_CSV',
    dateDebutPoste: '2025-02-20',
    estDonneeDemonstration: true,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-15T08:00:00Z',
    version: 1
  },
  {
    id: 'emp-demo-04',
    matricule: 'L-EMP-1004',
    identifiantNationalMasque: 'BK••••95',
    nom: 'CHERKAOUI',
    prenom: 'Ayoub',
    siteId: 'site-bsk',
    equipe: 'Équipe Après-midi',
    segment: 'Faisceau Moteur',
    ligne: 'Ligne 2',
    postePrincipalId: 'ws-04',
    statut: 'ACTIF',
    dateEntree: '2024-06-03',
    sourceDonnee: 'MANUEL',
    dateDebutPoste: '2026-08-01',
    estDonneeDemonstration: true,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-15T08:00:00Z',
    version: 1
  },
  {
    id: 'emp-demo-05',
    matricule: 'L-EMP-1005',
    identifiantNationalMasque: 'BL••••20',
    nom: 'ZIANI',
    prenom: 'Nadia',
    siteId: 'site-bsk',
    equipe: 'Équipe Nuit',
    segment: 'Planche de Bord',
    ligne: 'Ligne 1',
    postePrincipalId: 'ws-03',
    statut: 'ACTIF',
    dateEntree: '2025-07-01',
    sourceDonnee: 'MANUEL',
    dateDebutPoste: '2026-09-01',
    estDonneeDemonstration: true,
    createdAt: '2026-10-01T08:00:00Z',
    updatedAt: '2026-10-15T08:00:00Z',
    version: 1
  }
];

export const INITIAL_DEMO_ASSIGNMENTS: EmploymentAssignmentEvent[] = [
  {
    id: 'asg-demo-01',
    employeeId: 'emp-demo-01',
    nouveauPosteId: 'ws-01',
    nouveauSegment: 'Faisceau Habitacle',
    nouvelleEquipe: 'Équipe Matin',
    nouvelleLigne: 'Ligne 1',
    typeMouvement: 'AFFECTATION_INITIALE',
    dateEffet: '2025-04-15',
    auteurMatricule: 'L-ADM-101',
    auteurNom: 'Samira Alami',
    auteurRole: 'ADMINISTRATION',
    roleSimuleNonAuthentifie: true,
    motif: 'Affectation initiale de démonstration',
    createdAt: '2025-04-15T08:00:00Z'
  },
  {
    id: 'asg-demo-02',
    employeeId: 'emp-demo-02',
    nouveauPosteId: 'ws-05',
    nouveauSegment: 'Faisceau Habitacle',
    nouvelleEquipe: 'Équipe Matin',
    nouvelleLigne: 'Ligne 3',
    typeMouvement: 'AFFECTATION_INITIALE',
    dateEffet: '2025-05-10',
    auteurMatricule: 'L-RFM-601',
    auteurNom: 'Karim Benzekri',
    auteurRole: 'RESPONSABLE_PRODUCTION',
    roleSimuleNonAuthentifie: true,
    motif: 'Affectation initiale de démonstration sur banc électrique',
    createdAt: '2025-05-10T08:00:00Z'
  },
  {
    id: 'asg-demo-03',
    employeeId: 'emp-demo-03',
    nouveauPosteId: 'ws-02',
    nouveauSegment: 'Faisceau Moteur',
    nouvelleEquipe: 'Équipe Après-midi',
    nouvelleLigne: 'Ligne 2',
    typeMouvement: 'IMPORT_CSV',
    dateEffet: '2025-02-20',
    auteurMatricule: 'L-ADM-101',
    auteurNom: 'Samira Alami',
    auteurRole: 'ADMINISTRATION',
    roleSimuleNonAuthentifie: true,
    motif: 'Affectation initiale de démonstration (CSV)',
    createdAt: '2025-02-20T08:00:00Z'
  },
  {
    id: 'asg-demo-04a',
    employeeId: 'emp-demo-04',
    nouveauPosteId: 'ws-01',
    nouveauSegment: 'Faisceau Habitacle',
    nouvelleEquipe: 'Équipe Matin',
    nouvelleLigne: 'Ligne 1',
    typeMouvement: 'AFFECTATION_INITIALE',
    dateEffet: '2024-07-01',
    auteurMatricule: 'L-ADM-101',
    auteurNom: 'Samira Alami',
    auteurRole: 'ADMINISTRATION',
    roleSimuleNonAuthentifie: true,
    motif: 'Affectation initiale de démonstration',
    createdAt: '2024-07-01T08:00:00Z'
  },
  {
    id: 'asg-demo-04b',
    employeeId: 'emp-demo-04',
    ancienPosteId: 'ws-01',
    nouveauPosteId: 'ws-04',
    ancienSegment: 'Faisceau Habitacle',
    nouveauSegment: 'Faisceau Moteur',
    ancienneEquipe: 'Équipe Matin',
    nouvelleEquipe: 'Équipe Après-midi',
    ancienneLigne: 'Ligne 1',
    nouvelleLigne: 'Ligne 2',
    typeMouvement: 'CHANGEMENT_POSTE',
    dateEffet: '2026-08-01',
    auteurMatricule: 'L-RFM-601',
    auteurNom: 'Karim Benzekri',
    auteurRole: 'RESPONSABLE_PRODUCTION',
    roleSimuleNonAuthentifie: true,
    motif: 'Mobilité interne de démonstration vers Test AGRF (sans transfert automatique de qualification)',
    createdAt: '2026-08-01T08:00:00Z'
  },
  {
    id: 'asg-demo-05',
    employeeId: 'emp-demo-05',
    nouveauPosteId: 'ws-03',
    nouveauSegment: 'Planche de Bord',
    nouvelleEquipe: 'Équipe Nuit',
    nouvelleLigne: 'Ligne 1',
    typeMouvement: 'AFFECTATION_INITIALE',
    dateEffet: '2026-09-01',
    auteurMatricule: 'L-RFM-601',
    auteurNom: 'Karim Benzekri',
    auteurRole: 'RESPONSABLE_PRODUCTION',
    roleSimuleNonAuthentifie: true,
    motif: 'Affectation initiale de démonstration',
    createdAt: '2026-09-01T08:00:00Z'
  }
];

export const INITIAL_DEMO_ASSESSMENTS: EmployeeCompetencyAssessment[] = [
  // emp-demo-01 : Insertion 100 % valide (ACTIVE sur ws-01), Enrubannage 75 %
  {
    id: 'ass-demo-01',
    employeeId: 'emp-demo-01',
    competencyId: 'comp-terminal-ins',
    competencyVersion: '1.0.0-draft',
    workstationId: 'ws-01',
    niveau: 100,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    dateEvaluation: '2026-06-15',
    evaluateurMatricule: 'L-TRN-301',
    evaluateurNom: 'Youssef El Amrani',
    evaluateurRole: 'FORMATEUR_TERRAIN',
    roleSimuleNonAuthentifie: true,
    commentaire: 'Démonstration : maîtrise autonome insertion et pull-test.',
    statut: 'VALIDEE',
    coValidationQualiteRequise: false,
    versionEvaluation: 1,
    historiqueModifications: [
      {
        date: '2026-06-15T10:00:00Z',
        auteurMatricule: 'L-TRN-301',
        auteurNom: 'Youssef El Amrani',
        auteurRole: 'FORMATEUR_TERRAIN',
        action: 'CLOTURE',
        details: 'Évaluation initiale de démonstration clôturée à 100 %.',
        roleSimuleNonAuthentifie: true
      }
    ],
    dateExpiration: '2027-06-15',
    periodiciteAppliqueeMois: 12,
    regleExpirationSource: 'POSTE',
    estDonneeDemonstration: true,
    createdAt: '2026-06-15T10:00:00Z',
    updatedAt: '2026-06-15T10:00:00Z'
  },
  {
    id: 'ass-demo-02',
    employeeId: 'emp-demo-01',
    competencyId: 'comp-taping-std',
    competencyVersion: '1.0.0-draft',
    workstationId: 'ws-02',
    niveau: 75,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    dateEvaluation: '2026-07-10',
    evaluateurMatricule: 'L-TRN-302',
    evaluateurNom: 'Sara Tazi',
    evaluateurRole: 'FORMATEUR_TERRAIN',
    roleSimuleNonAuthentifie: true,
    commentaire: 'Démonstration : polyvalence enrubannage avec contrôle renforcé.',
    statut: 'VALIDEE',
    coValidationQualiteRequise: false,
    versionEvaluation: 1,
    historiqueModifications: [
      {
        date: '2026-07-10T09:00:00Z',
        auteurMatricule: 'L-TRN-302',
        auteurNom: 'Sara Tazi',
        auteurRole: 'FORMATEUR_TERRAIN',
        action: 'CLOTURE',
        details: 'Évaluation polyvalence clôturée à 75 %.',
        roleSimuleNonAuthentifie: true
      }
    ],
    dateExpiration: '2027-07-10',
    periodiciteAppliqueeMois: 12,
    regleExpirationSource: 'POSTE',
    estDonneeDemonstration: true,
    createdAt: '2026-07-10T09:00:00Z',
    updatedAt: '2026-07-10T09:00:00Z'
  },
  // emp-demo-02 : Test électrique 100 % co-validé Qualité, échéance 6 mois bientôt due (~2026-12-15)
  {
    id: 'ass-demo-03',
    employeeId: 'emp-demo-02',
    competencyId: 'comp-elec-test',
    competencyVersion: '1.0.0-draft',
    workstationId: 'ws-05',
    niveau: 100,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    dateEvaluation: '2026-06-15',
    evaluateurMatricule: 'L-TRN-301',
    evaluateurNom: 'Youssef El Amrani',
    evaluateurRole: 'FORMATEUR_TERRAIN',
    roleSimuleNonAuthentifie: true,
    commentaire: 'Démonstration : maîtrise banc électrique TNC validée et co-validée Qualité.',
    statut: 'VALIDEE',
    coValidationQualiteRequise: true,
    coValidationQualite: {
      statut: 'CO_VALIDEE',
      decideParMatricule: 'L-QAL-701',
      decideParNom: 'Houda Belkacem',
      decideParRole: 'QUALITE',
      dateDecision: '2026-06-16T11:00:00Z',
      commentaire: 'Co-validation Qualité de démonstration conforme.',
      mentionDemonstration: DEMO_VISA_NOTICE.fr,
      roleSimuleNonAuthentifie: true
    },
    versionEvaluation: 1,
    historiqueModifications: [
      {
        date: '2026-06-15T14:00:00Z',
        auteurMatricule: 'L-TRN-301',
        auteurNom: 'Youssef El Amrani',
        auteurRole: 'FORMATEUR_TERRAIN',
        action: 'CLOTURE',
        details: 'Évaluation test électrique clôturée à 100 %.',
        roleSimuleNonAuthentifie: true
      }
    ],
    dateExpiration: '2026-12-15',
    periodiciteAppliqueeMois: 6,
    regleExpirationSource: 'POSTE',
    estDonneeDemonstration: true,
    createdAt: '2026-06-15T14:00:00Z',
    updatedAt: '2026-06-16T11:00:00Z'
  },
  // emp-demo-03 : Enrubannage expirée (2026-09-30) -> illustre EXPIREE
  {
    id: 'ass-demo-04',
    employeeId: 'emp-demo-03',
    competencyId: 'comp-taping-std',
    competencyVersion: '1.0.0-draft',
    workstationId: 'ws-02',
    niveau: 75,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    dateEvaluation: '2025-09-30',
    evaluateurMatricule: 'L-TRN-302',
    evaluateurNom: 'Sara Tazi',
    evaluateurRole: 'FORMATEUR_TERRAIN',
    roleSimuleNonAuthentifie: true,
    commentaire: 'Démonstration : évaluation annuelle arrivée à expiration.',
    statut: 'VALIDEE',
    coValidationQualiteRequise: false,
    versionEvaluation: 1,
    historiqueModifications: [
      {
        date: '2025-09-30T09:00:00Z',
        auteurMatricule: 'L-TRN-302',
        auteurNom: 'Sara Tazi',
        auteurRole: 'FORMATEUR_TERRAIN',
        action: 'CLOTURE',
        details: 'Évaluation de démonstration clôturée à 75 %.',
        roleSimuleNonAuthentifie: true
      }
    ],
    dateExpiration: '2026-09-30',
    periodiciteAppliqueeMois: 12,
    regleExpirationSource: 'POSTE',
    estDonneeDemonstration: true,
    createdAt: '2025-09-30T09:00:00Z',
    updatedAt: '2025-09-30T09:00:00Z'
  },
  // emp-demo-04 : Insertion 100 % (co-validée), mais Test électrique évalué à 0 % (distinct de NON_EVALUE)
  {
    id: 'ass-demo-05',
    employeeId: 'emp-demo-04',
    competencyId: 'comp-terminal-ins',
    competencyVersion: '1.0.0-draft',
    workstationId: 'ws-04',
    niveau: 100,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    dateEvaluation: '2026-08-15',
    evaluateurMatricule: 'L-TRN-301',
    evaluateurNom: 'Youssef El Amrani',
    evaluateurRole: 'FORMATEUR_TERRAIN',
    roleSimuleNonAuthentifie: true,
    commentaire: 'Démonstration : compétence insertion conservée après mobilité.',
    statut: 'VALIDEE',
    coValidationQualiteRequise: true,
    coValidationQualite: {
      statut: 'CO_VALIDEE',
      decideParMatricule: 'L-QAL-701',
      decideParNom: 'Houda Belkacem',
      decideParRole: 'QUALITE',
      dateDecision: '2026-08-16T09:30:00Z',
      commentaire: 'Co-validation Qualité de démonstration.',
      mentionDemonstration: DEMO_VISA_NOTICE.fr,
      roleSimuleNonAuthentifie: true
    },
    versionEvaluation: 1,
    historiqueModifications: [
      {
        date: '2026-08-15T10:00:00Z',
        auteurMatricule: 'L-TRN-301',
        auteurNom: 'Youssef El Amrani',
        auteurRole: 'FORMATEUR_TERRAIN',
        action: 'CLOTURE',
        details: 'Évaluation insertion 100 % clôturée.',
        roleSimuleNonAuthentifie: true
      }
    ],
    dateExpiration: '2027-02-15',
    periodiciteAppliqueeMois: 6,
    regleExpirationSource: 'POSTE',
    estDonneeDemonstration: true,
    createdAt: '2026-08-15T10:00:00Z',
    updatedAt: '2026-08-16T09:30:00Z'
  },
  {
    id: 'ass-demo-06',
    employeeId: 'emp-demo-04',
    competencyId: 'comp-elec-test',
    competencyVersion: '1.0.0-draft',
    workstationId: 'ws-04',
    niveau: 0,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    dateEvaluation: '2026-09-10',
    evaluateurMatricule: 'L-TRN-302',
    evaluateurNom: 'Sara Tazi',
    evaluateurRole: 'FORMATEUR_TERRAIN',
    roleSimuleNonAuthentifie: true,
    commentaire: 'Démonstration : évalué à 0 % (non maîtrisé, distinct de Non évalué).',
    statut: 'VALIDEE',
    coValidationQualiteRequise: true,
    coValidationQualite: {
      statut: 'EN_ATTENTE_QUALITE',
      mentionDemonstration: DEMO_VISA_NOTICE.fr,
      roleSimuleNonAuthentifie: true
    },
    versionEvaluation: 1,
    historiqueModifications: [
      {
        date: '2026-09-10T15:00:00Z',
        auteurMatricule: 'L-TRN-302',
        auteurNom: 'Sara Tazi',
        auteurRole: 'FORMATEUR_TERRAIN',
        action: 'CLOTURE',
        details: 'Évaluation initiale test électrique clôturée à 0 %.',
        roleSimuleNonAuthentifie: true
      }
    ],
    dateExpiration: '2027-03-10',
    periodiciteAppliqueeMois: 6,
    regleExpirationSource: 'POSTE',
    estDonneeDemonstration: true,
    createdAt: '2026-09-10T15:00:00Z',
    updatedAt: '2026-09-10T15:00:00Z'
  },
  // emp-demo-05 : Enrubannage 100 %, Géométrie 100 % mais co-validation Qualité EN_ATTENTE_QUALITE
  {
    id: 'ass-demo-07',
    employeeId: 'emp-demo-05',
    competencyId: 'comp-taping-std',
    competencyVersion: '1.0.0-draft',
    workstationId: 'ws-03',
    niveau: 100,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    dateEvaluation: '2026-10-05',
    evaluateurMatricule: 'L-TRN-301',
    evaluateurNom: 'Youssef El Amrani',
    evaluateurRole: 'FORMATEUR_TERRAIN',
    roleSimuleNonAuthentifie: true,
    commentaire: 'Démonstration : enrubannage conforme 100 %.',
    statut: 'VALIDEE',
    coValidationQualiteRequise: false,
    versionEvaluation: 1,
    historiqueModifications: [
      {
        date: '2026-10-05T08:00:00Z',
        auteurMatricule: 'L-TRN-301',
        auteurNom: 'Youssef El Amrani',
        auteurRole: 'FORMATEUR_TERRAIN',
        action: 'CLOTURE',
        details: 'Clôture évaluation 100 %.',
        roleSimuleNonAuthentifie: true
      }
    ],
    dateExpiration: '2027-10-05',
    periodiciteAppliqueeMois: 12,
    regleExpirationSource: 'GLOBAL_PROVISOIRE',
    estDonneeDemonstration: true,
    createdAt: '2026-10-05T08:00:00Z',
    updatedAt: '2026-10-05T08:00:00Z'
  },
  {
    id: 'ass-demo-08',
    employeeId: 'emp-demo-05',
    competencyId: 'comp-geom-ctrl',
    competencyVersion: '1.0.0-draft',
    workstationId: 'ws-03',
    niveau: 100,
    evaluationScaleVersion: EVALUATION_SCALE_VERSION,
    dateEvaluation: '2026-10-12',
    evaluateurMatricule: 'L-TRN-301',
    evaluateurNom: 'Youssef El Amrani',
    evaluateurRole: 'FORMATEUR_TERRAIN',
    roleSimuleNonAuthentifie: true,
    commentaire: 'Démonstration : géométrie 100 %, en attente de co-validation Qualité.',
    statut: 'VALIDEE',
    coValidationQualiteRequise: true,
    coValidationQualite: {
      statut: 'EN_ATTENTE_QUALITE',
      mentionDemonstration: DEMO_VISA_NOTICE.fr,
      roleSimuleNonAuthentifie: true
    },
    versionEvaluation: 1,
    historiqueModifications: [
      {
        date: '2026-10-12T10:00:00Z',
        auteurMatricule: 'L-TRN-301',
        auteurNom: 'Youssef El Amrani',
        auteurRole: 'FORMATEUR_TERRAIN',
        action: 'CLOTURE',
        details: 'Clôture évaluation 100 % (co-validation Qualité requise).',
        roleSimuleNonAuthentifie: true
      }
    ],
    dateExpiration: '2027-10-12',
    periodiciteAppliqueeMois: 12,
    regleExpirationSource: 'GLOBAL_PROVISOIRE',
    estDonneeDemonstration: true,
    createdAt: '2026-10-12T10:00:00Z',
    updatedAt: '2026-10-12T10:00:00Z'
  }
];

export const INITIAL_DEMO_QUALIFICATIONS: EmployeePosteQualification[] = [
  {
    id: 'qual-emp-demo-01',
    employeeId: 'emp-demo-01',
    workstationId: 'ws-01',
    statut: 'ACTIVE',
    dateObtention: '2026-06-15',
    dateExpiration: '2027-06-15',
    periodiciteEffectiveMois: 12,
    sourcePeriodicite: 'POSTE',
    prochaineEvaluationDue: '2027-06-15',
    validationsRequises: ['VALIDATION_FORMATEUR', 'VALIDATION_PRODUCTION'],
    validationsPresentes: [
      {
        id: 'vis-emp-01a',
        typeVisa: 'VALIDATION_FORMATEUR',
        roleRequis: 'FORMATEUR_TERRAIN',
        roleSimuleUtilise: 'FORMATEUR_TERRAIN',
        auteurMatricule: 'L-TRN-301',
        auteurNom: 'Youssef El Amrani',
        decision: 'ACCORDE',
        dateValidation: '2026-06-15T10:15:00Z',
        commentaire: 'Validation formateur de démonstration.',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      },
      {
        id: 'vis-emp-01b',
        typeVisa: 'VALIDATION_PRODUCTION',
        roleRequis: 'RESPONSABLE_PRODUCTION',
        roleSimuleUtilise: 'RESPONSABLE_PRODUCTION',
        auteurMatricule: 'L-RFM-601',
        auteurNom: 'Karim Benzekri',
        decision: 'ACCORDE',
        dateValidation: '2026-06-15T11:00:00Z',
        commentaire: 'Qualification poste activée (démonstration).',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      }
    ],
    versionReferentiel: EMPLOYEE_COMPETENCY_REFERENTIAL_VERSION,
    historiqueDecisions: [
      {
        id: 'qdec-demo-01',
        dateDecision: '2026-06-15T11:00:00Z',
        statutPrecedent: 'EN_ATTENTE_VALIDATION',
        statutNouveau: 'ACTIVE',
        auteurMatricule: 'L-RFM-601',
        auteurNom: 'Karim Benzekri',
        auteurRole: 'RESPONSABLE_PRODUCTION',
        motif: 'Activation initiale de démonstration sur PST-INS-01.',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      }
    ],
    estDonneeDemonstration: true,
    createdAt: '2026-06-15T11:00:00Z',
    updatedAt: '2026-06-15T11:00:00Z'
  },
  {
    id: 'qual-emp-demo-02',
    employeeId: 'emp-demo-02',
    workstationId: 'ws-05',
    statut: 'ACTIVE',
    dateObtention: '2026-06-16',
    dateExpiration: '2026-12-16',
    periodiciteEffectiveMois: 6,
    sourcePeriodicite: 'POSTE',
    prochaineEvaluationDue: '2026-12-16',
    validationsRequises: ['VALIDATION_FORMATEUR', 'CO_VALIDATION_QUALITE', 'VALIDATION_PRODUCTION'],
    validationsPresentes: [
      {
        id: 'vis-emp-02a',
        typeVisa: 'VALIDATION_FORMATEUR',
        roleRequis: 'FORMATEUR_TERRAIN',
        roleSimuleUtilise: 'FORMATEUR_TERRAIN',
        auteurMatricule: 'L-TRN-301',
        auteurNom: 'Youssef El Amrani',
        decision: 'ACCORDE',
        dateValidation: '2026-06-15T14:30:00Z',
        commentaire: 'Validation formateur banc TNC.',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      },
      {
        id: 'vis-emp-02b',
        typeVisa: 'CO_VALIDATION_QUALITE',
        roleRequis: 'QUALITE',
        roleSimuleUtilise: 'QUALITE',
        auteurMatricule: 'L-QAL-701',
        auteurNom: 'Houda Belkacem',
        decision: 'ACCORDE',
        dateValidation: '2026-06-16T11:00:00Z',
        commentaire: 'Co-validation Qualité de démonstration.',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      },
      {
        id: 'vis-emp-02c',
        typeVisa: 'VALIDATION_PRODUCTION',
        roleRequis: 'RESPONSABLE_PRODUCTION',
        roleSimuleUtilise: 'RESPONSABLE_PRODUCTION',
        auteurMatricule: 'L-RFM-601',
        auteurNom: 'Karim Benzekri',
        decision: 'ACCORDE',
        dateValidation: '2026-06-16T14:00:00Z',
        commentaire: 'Qualification active 6 mois (démonstration).',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      }
    ],
    versionReferentiel: EMPLOYEE_COMPETENCY_REFERENTIAL_VERSION,
    historiqueDecisions: [
      {
        id: 'qdec-demo-02',
        dateDecision: '2026-06-16T14:00:00Z',
        statutPrecedent: 'EN_ATTENTE_VALIDATION',
        statutNouveau: 'ACTIVE',
        auteurMatricule: 'L-RFM-601',
        auteurNom: 'Karim Benzekri',
        auteurRole: 'RESPONSABLE_PRODUCTION',
        motif: 'Activation qualification banc électrique (réévaluation 6 mois).',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      }
    ],
    estDonneeDemonstration: true,
    createdAt: '2026-06-16T14:00:00Z',
    updatedAt: '2026-06-16T14:00:00Z'
  },
  {
    id: 'qual-emp-demo-03',
    employeeId: 'emp-demo-03',
    workstationId: 'ws-02',
    statut: 'ACTIVE',
    dateObtention: '2025-09-30',
    dateExpiration: '2026-09-30',
    periodiciteEffectiveMois: 12,
    sourcePeriodicite: 'POSTE',
    prochaineEvaluationDue: '2026-09-30',
    validationsRequises: ['VALIDATION_FORMATEUR', 'VALIDATION_PRODUCTION'],
    validationsPresentes: [
      {
        id: 'vis-emp-03a',
        typeVisa: 'VALIDATION_FORMATEUR',
        roleRequis: 'FORMATEUR_TERRAIN',
        roleSimuleUtilise: 'FORMATEUR_TERRAIN',
        auteurMatricule: 'L-TRN-302',
        auteurNom: 'Sara Tazi',
        decision: 'ACCORDE',
        dateValidation: '2025-09-30T10:00:00Z',
        commentaire: 'Validation formateur initiale.',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      },
      {
        id: 'vis-emp-03b',
        typeVisa: 'VALIDATION_PRODUCTION',
        roleRequis: 'RESPONSABLE_PRODUCTION',
        roleSimuleUtilise: 'RESPONSABLE_PRODUCTION',
        auteurMatricule: 'L-RFM-601',
        auteurNom: 'Karim Benzekri',
        decision: 'ACCORDE',
        dateValidation: '2025-09-30T11:00:00Z',
        commentaire: 'Activation qualification annuelle (arrivée à échéance le 2026-09-30).',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      }
    ],
    versionReferentiel: EMPLOYEE_COMPETENCY_REFERENTIAL_VERSION,
    historiqueDecisions: [
      {
        id: 'qdec-demo-03',
        dateDecision: '2025-09-30T11:00:00Z',
        statutPrecedent: 'EN_ATTENTE_VALIDATION',
        statutNouveau: 'ACTIVE',
        auteurMatricule: 'L-RFM-601',
        auteurNom: 'Karim Benzekri',
        auteurRole: 'RESPONSABLE_PRODUCTION',
        motif: 'Activation initiale de démonstration.',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      }
    ],
    estDonneeDemonstration: true,
    createdAt: '2025-09-30T11:00:00Z',
    updatedAt: '2025-09-30T11:00:00Z'
  },
  // emp-demo-04 conserve sa qualification historique sur son ancien poste ws-01, mais N'A PAS de qualification active sur ws-04 !
  {
    id: 'qual-emp-demo-04-old',
    employeeId: 'emp-demo-04',
    workstationId: 'ws-01',
    statut: 'ACTIVE',
    dateObtention: '2026-02-15',
    dateExpiration: '2027-02-15',
    periodiciteEffectiveMois: 12,
    sourcePeriodicite: 'POSTE',
    prochaineEvaluationDue: '2027-02-15',
    validationsRequises: ['VALIDATION_FORMATEUR', 'VALIDATION_PRODUCTION'],
    validationsPresentes: [
      {
        id: 'vis-emp-04a',
        typeVisa: 'VALIDATION_FORMATEUR',
        roleRequis: 'FORMATEUR_TERRAIN',
        roleSimuleUtilise: 'FORMATEUR_TERRAIN',
        auteurMatricule: 'L-TRN-301',
        auteurNom: 'Youssef El Amrani',
        decision: 'ACCORDE',
        dateValidation: '2026-02-15T10:00:00Z',
        commentaire: 'Validation sur ancien poste PST-INS-01.',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      },
      {
        id: 'vis-emp-04b',
        typeVisa: 'VALIDATION_PRODUCTION',
        roleRequis: 'RESPONSABLE_PRODUCTION',
        roleSimuleUtilise: 'RESPONSABLE_PRODUCTION',
        auteurMatricule: 'L-RFM-601',
        auteurNom: 'Karim Benzekri',
        decision: 'ACCORDE',
        dateValidation: '2026-02-15T11:00:00Z',
        commentaire: 'Qualification active sur ancien poste PST-INS-01 (non transférée sur PST-AGRF-01).',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      }
    ],
    versionReferentiel: EMPLOYEE_COMPETENCY_REFERENTIAL_VERSION,
    historiqueDecisions: [
      {
        id: 'qdec-demo-04',
        dateDecision: '2026-02-15T11:00:00Z',
        statutPrecedent: 'EN_ATTENTE_VALIDATION',
        statutNouveau: 'ACTIVE',
        auteurMatricule: 'L-RFM-601',
        auteurNom: 'Karim Benzekri',
        auteurRole: 'RESPONSABLE_PRODUCTION',
        motif: 'Activation qualification PST-INS-01.',
        mentionDemonstration: DEMO_VISA_NOTICE.fr,
        roleSimuleNonAuthentifie: true
      }
    ],
    estDonneeDemonstration: true,
    createdAt: '2026-02-15T11:00:00Z',
    updatedAt: '2026-02-15T11:00:00Z'
  }
];
