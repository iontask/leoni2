/**
 * LEONI QualiTrack - Moteur de Verrouillage Qualité Poka-Yoke
 * Une règle bloque une action si une condition n’est pas remplie et explique pourquoi en une phrase.
 * Une dérogation exige un rôle habilité et un motif impératif, et laisse une trace d'audit.
 */

import {
  AssignmentRecommendationResult,
  PokaYokeRuleResult,
  PracticalExerciseAttempt,
  Recruit,
  SystemParameter,
  UserProfile,
  UserRole,
  Workstation
} from '../types';
import { PracticalExerciseEngine } from './practicalExerciseEngine';

export type PokaYokeAction =
  | 'AFFECTATION_POSTE'
  | 'AFFECTATION_POSTE_CRITIQUE'
  | 'SAISIE_SUIVI_POSTE'
  | 'VISA_QUALIFICATION_QUALITE'
  | 'VISA_QUALIFICATION_PRODUCTION'
  | 'VALIDATION_FINALE_QUALIFICATION'
  | 'MODIFICATION_PARAMETRE'
  | 'IMPORT_MASSE';

export class PokaYokeEngine {
  /**
   * Évalue si une action est autorisée sur une recrue selon les règles Poka-yoke en vigueur.
   * Phase 2B : n'accepte plus `ecoleScorePratique` ni le booléen hérité `testPratiqueValide`
   * comme preuve de compétence pratique structurée.
   */
  public static evaluate(
    action: PokaYokeAction,
    context: {
      recruit?: Recruit;
      currentUser: UserProfile;
      parameters: SystemParameter[];
      workstation?: Workstation;
      recommendation?: AssignmentRecommendationResult;
      practicalAttempts?: PracticalExerciseAttempt[];
      referenceDateIso?: string;
    }
  ): PokaYokeRuleResult {
    const {
      recruit,
      currentUser,
      parameters,
      workstation,
      recommendation,
      practicalAttempts,
      referenceDateIso
    } = context;

    const defaultDerogationRoles: UserRole[] = [
      'RESPONSABLE_PRODUCTION',
      'REFERENT_LEARNING',
      'QUALITE',
      'ADMIN'
    ];

    const evaluatePracticalRecommendationLock = (
      rec: AssignmentRecommendationResult,
      wsLabel: string
    ): PokaYokeRuleResult | null => {
      if (rec.statutRecommandation === 'COMPATIBLE' || rec.statutRecommandation === 'COMPATIBLE_AVEC_ACCOMPAGNEMENT') {
        return null;
      }

      const roles = rec.derogationPossible ? defaultDerogationRoles : [];
      const nonDerogSuffixFr = !rec.derogationPossible
        ? ` Dérogation interdite sur exigence(s) non dérogeable(s) : ${rec.exigencesNonDerogeablesEnDefaut.join(', ')}.`
        : '';
      const nonDerogSuffixEn = !rec.derogationPossible
        ? ` Waiver prohibited on non-derogable requirement(s): ${rec.exigencesNonDerogeablesEnDefaut.join(', ')}.`
        : '';

      if (rec.statutRecommandation === 'DONNEES_INSUFFISANTES') {
        const missingSummaryFr = rec.donneesManquantesFr[0] || 'évaluation(s) pratique(s) structurée(s) manquante(s)';
        const missingSummaryEn = rec.donneesManquantesEn[0] || 'missing structured practical evaluation(s)';
        return {
          autorise: false,
          motifBlocageType: 'DONNEES_MANQUANTES',
          messageBlocage: `Verrou Poka-Yoke (Données insuffisantes — impossible de conclure) sur ${wsLabel} : ${missingSummaryFr}${nonDerogSuffixFr}`,
          messageBlocageEn: `Poka-Yoke Lock (Insufficient data — unable to conclude) on ${wsLabel}: ${missingSummaryEn}${nonDerogSuffixEn}`,
          messageBlocageAr: `إقفال وقائي (معطيات غير كافية لتأكيد الملاءمة) للمركز ${wsLabel} : ${rec.donneesManquantesAr[0] || 'تقييمات تطبيقية منظمة ناقصة.'}`,
          derogationPossible: rec.derogationPossible,
          rolesHabilitesDerogation: roles
        };
      }

      // NON_RECOMMANDE
      const hasExpiredOrVersionIssue = rec.exigencesPratiquesEvaluees.some(
        (e) =>
          e.requirement.obligatoire &&
          (e.statut === 'EXPIREE' || e.statut === 'VERSION_GRILLE_INCOMPATIBLE')
      );
      const blockerFr = rec.pointsBloquantsFr[0] || 'exigence pratique obligatoire non satisfaite';
      const blockerEn = rec.pointsBloquantsEn[0] || 'mandatory practical requirement not met';

      return {
        autorise: false,
        motifBlocageType: hasExpiredOrVersionIssue
          ? 'EXIGENCE_EXPIREE_OU_VERSION'
          : 'COMPETENCE_INSUFFISANTE',
        messageBlocage: `Verrou Poka-Yoke (Non recommandé) sur ${wsLabel} : ${blockerFr}${nonDerogSuffixFr}`,
        messageBlocageEn: `Poka-Yoke Lock (Not recommended) on ${wsLabel}: ${blockerEn}${nonDerogSuffixEn}`,
        messageBlocageAr: `إقفال وقائي (غير موصى به) للمركز ${wsLabel} : ${rec.pointsBloquantsAr[0] || 'متطلب تطبيقي إجباري غير مستوفى.'}`,
        derogationPossible: rec.derogationPossible,
        rolesHabilitesDerogation: roles
      };
    };

    switch (action) {
      case 'AFFECTATION_POSTE': {
        if (!recruit) return { autorise: false, derogationPossible: false, rolesHabilitesDerogation: [] };

        const ecoleMinJours = Number(parameters.find((p) => p.cle === 'DUREE_ECOLE_JOURS')?.valeur ?? 5);
        const estEcoleValidee = recruit.ecoleValidee && recruit.ecoleJoursValides >= ecoleMinJours;

        if (!estEcoleValidee) {
          return {
            autorise: false,
            motifBlocageType: 'PREREQUIS_ECOLE',
            messageBlocage: `Verrou Poka-Yoke : L’opérateur n’a pas validé les ${ecoleMinJours} jours requis à l’école de câblage.`,
            messageBlocageEn: `Poka-Yoke Lock: The operator has not completed the required ${ecoleMinJours} days at the wire harness training school.`,
            messageBlocageAr: `إقفال وقائي : المستفيد لم يستكمل أو لم يصادق على ${ecoleMinJours} أيام المطلوبة بمدرسة الكوابل.`,
            derogationPossible: true,
            rolesHabilitesDerogation: ['RESPONSABLE_PRODUCTION', 'REFERENT_LEARNING', 'ADMIN']
          };
        }

        if (recommendation) {
          const recLock = evaluatePracticalRecommendationLock(
            recommendation,
            workstation?.code || recommendation.workstationId
          );
          if (recLock) return recLock;
        }

        return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
      }

      case 'AFFECTATION_POSTE_CRITIQUE': {
        if (!recruit) return { autorise: false, derogationPossible: false, rolesHabilitesDerogation: [] };

        const ecoleMinJours = Number(parameters.find((p) => p.cle === 'DUREE_ECOLE_JOURS')?.valeur ?? 5);
        const seuilNoteCritique = Number(
          workstation?.prerequis?.noteEcoleMin ??
            parameters.find((p) => p.cle === 'NOTE_MIN_POSTE_CRITIQUE')?.valeur ??
            16
        );
        const wsCode = workstation?.code || 'Poste critique';

        // 1. Assiduité 5j complète
        if (!recruit.ecoleValidee || (recruit.ecoleJoursValides || 0) < ecoleMinJours) {
          return {
            autorise: false,
            motifBlocageType: 'PREREQUIS_ECOLE',
            messageBlocage: `Verrou Poka-Yoke : L’accès au poste critique ${wsCode} exige l'accomplissement des ${ecoleMinJours} jours d'école sans absence.`,
            messageBlocageEn: `Poka-Yoke Lock: Access to critical workstation ${wsCode} requires completing all ${ecoleMinJours} school days with zero absences.`,
            messageBlocageAr: `إقفال وقائي : التوجيه للمركز الحرج ${wsCode} يستلزم استيفاء ${ecoleMinJours} أيام كاملة بمدرسة التكوين بدون أي غياب.`,
            derogationPossible: recommendation ? recommendation.derogationPossible : true,
            rolesHabilitesDerogation:
              recommendation && !recommendation.derogationPossible ? [] : defaultDerogationRoles
          };
        }

        // 2. Note minimale école (théorie)
        const noteTheorie = recruit.ecoleScoreTheorie || 0;
        if (noteTheorie < seuilNoteCritique) {
          return {
            autorise: false,
            motifBlocageType: 'PREREQUIS_ECOLE',
            messageBlocage: `Verrou Poka-Yoke : Note école (${noteTheorie}/20) insuffisante pour le poste critique ${wsCode} (seuil requis : ${seuilNoteCritique}/20).`,
            messageBlocageEn: `Poka-Yoke Lock: School score (${noteTheorie}/20) is insufficient for critical workstation ${wsCode} (minimum required: ${seuilNoteCritique}/20).`,
            messageBlocageAr: `إقفال وقائي : نقطة المدرسة (${noteTheorie}/20) غير كافية لمركز العمل الحرج ${wsCode} (الحد الأدنى : ${seuilNoteCritique}/20).`,
            derogationPossible: recommendation ? recommendation.derogationPossible : true,
            rolesHabilitesDerogation:
              recommendation && !recommendation.derogationPossible ? [] : defaultDerogationRoles
          };
        }

        // 3. Exigences pratiques structurées (Phase 2B : ni ecoleScorePratique ni testPratiqueValide hérité ne suffisent)
        if (recommendation) {
          const recLock = evaluatePracticalRecommendationLock(recommendation, wsCode);
          if (recLock) return recLock;
          return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
        }

        // Mode direct sans objet recommendation précalculé : vérifie les tentatives pratiques structurées
        const configuredReqs = workstation?.exigencesPratiques;
        if (Array.isArray(configuredReqs) && configuredReqs.length === 0) {
          return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
        }

        const mandatoryReqs = (configuredReqs || []).filter((r) => r.obligatoire);
        const attempts = practicalAttempts || [];
        const hasNonDerogableMandatory = mandatoryReqs.some((r) => !r.derogeable);

        if (mandatoryReqs.length > 0) {
          const missingFamily = mandatoryReqs.find((req) => {
            const valid = PracticalExerciseEngine.selectLatestValidAttempt(attempts, {
              recrueId: recruit.id,
              famille: req.exerciseFamily,
              exerciseId: req.exerciseId,
              nowIso: referenceDateIso
            });
            if (!valid) return true;
            if (req.versionGrilleAttendue && valid.definitionSnapshot.versionGrille !== req.versionGrilleAttendue) {
              return true;
            }
            const mean = valid.resumeCalcul.scoreMoyenIndicatifPourcent;
            return mean === null || mean < req.niveauMinimalRequis;
          });

          if (missingFamily) {
            return {
              autorise: false,
              motifBlocageType: 'DONNEES_MANQUANTES',
              messageBlocage: `Verrou Poka-Yoke : Exigence pratique structurée non satisfaite ou manquante (${missingFamily.exerciseFamily}) pour le poste critique ${wsCode}. Les anciens indicateurs hérités ne se substituent pas aux exercices pratiques structurés.`,
              messageBlocageEn: `Poka-Yoke Lock: Structured practical requirement missing or unmet (${missingFamily.exerciseFamily}) for critical workstation ${wsCode}. Legacy indicators cannot substitute for structured practical exercises.`,
              messageBlocageAr: `إقفال وقائي : متطلب تطبيقي منظم ناقص أو غير مستوفى (${missingFamily.exerciseFamily}) للمركز الحرج ${wsCode}.`,
              derogationPossible: !hasNonDerogableMandatory,
              rolesHabilitesDerogation: hasNonDerogableMandatory ? [] : defaultDerogationRoles
            };
          }
          return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
        }

        // Poste critique sans exigencesPratiques fournies explicitement : exige au moins une tentative pratique structurée valide
        const anyValidStructured = PracticalExerciseEngine.selectLatestValidAttempt(attempts, {
          recrueId: recruit.id,
          nowIso: referenceDateIso
        });
        if (!anyValidStructured) {
          return {
            autorise: false,
            motifBlocageType: 'DONNEES_MANQUANTES',
            messageBlocage: `Verrou Poka-Yoke : Aucune tentative d'exercice pratique structurée et valide trouvée pour le poste critique ${wsCode}. La note école ou le drapeau historique ne suffisent pas.`,
            messageBlocageEn: `Poka-Yoke Lock: No valid structured practical exercise attempt found for critical workstation ${wsCode}. School score or legacy boolean flag are not sufficient.`,
            messageBlocageAr: `إقفال وقائي : لا توجد أي محاولة تمرين تطبيقي منظمة وصالحة للمركز الحرج ${wsCode}.`,
            derogationPossible: true,
            rolesHabilitesDerogation: defaultDerogationRoles
          };
        }

        return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
      }

      case 'SAISIE_SUIVI_POSTE': {
        if (!recruit) return { autorise: false, derogationPossible: false, rolesHabilitesDerogation: [] };
        
        if (!recruit.typologiePoste || recruit.statut === 'EN_ECOLE') {
          return {
            autorise: false,
            messageBlocage: 'Verrou Poka-Yoke : L’opérateur doit être formellement affecté à une typologie de poste avant la saisie au poste.',
            messageBlocageEn: 'Poka-Yoke Lock: The operator must be formally assigned to a workstation typology before starting on-the-job follow-up.',
            messageBlocageAr: 'إقفال وقائي : يجب توجيه المستفيد رسمياً لمركز عمل وتحديد نوعه قبل بدء تتبع مركز العمل.',
            derogationPossible: false,
            rolesHabilitesDerogation: []
          };
        }
        return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
      }

      case 'VISA_QUALIFICATION_QUALITE':
      case 'VISA_QUALIFICATION_PRODUCTION':
      case 'VALIDATION_FINALE_QUALIFICATION': {
        if (!recruit) return { autorise: false, derogationPossible: false, rolesHabilitesDerogation: [] };
        
        const dureePosteJours = Number(parameters.find((p) => p.cle === 'DUREE_POSTE_JOURS')?.valeur ?? 28);
        const seuilCM = Number(parameters.find((p) => p.cle === 'SEUIL_CARRE_MAGIQUE_POINTS')?.valeur ?? 14);

        if (recruit.estEnProlongation || recruit.statut === 'NON_QUALIFIE_PROLONGATION') {
          return {
            autorise: false,
            messageBlocage: `Verrou Poka-Yoke : L’opérateur est en prolongation (${recruit.motifProlongation || 'Obligation de refaire la formation suite à dépassement du seuil de défauts'}). Mise en autonomie bloquée.`,
            messageBlocageEn: `Poka-Yoke Lock: The operator is under training extension (${recruit.motifProlongation || 'Mandatory retraining after exceeding daily defect threshold'}). Autonomous clearance is blocked.`,
            messageBlocageAr: `إقفال وقائي : المستفيد في فترة تمديد (${recruit.motifProlongation || 'إلزامي إعادة التكوين بسبب تجاوز العيوب'}). المرور للاستقلالية ممنوع.`,
            derogationPossible: true,
            rolesHabilitesDerogation: ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN']
          };
        }

        if (recruit.joursSuiviCompletes < dureePosteJours) {
          return {
            autorise: false,
            messageBlocage: `Verrou Poka-Yoke : Le cycle de suivi au poste est incomplet (${recruit.joursSuiviCompletes}/${dureePosteJours} jours effectués).`,
            messageBlocageEn: `Poka-Yoke Lock: On-the-job follow-up cycle is incomplete (${recruit.joursSuiviCompletes}/${dureePosteJours} days completed).`,
            messageBlocageAr: `إقفال وقائي : دورة التتبع بمركز العمل غير مكتملة (${recruit.joursSuiviCompletes}/${dureePosteJours} يوماً منجزة).`,
            derogationPossible: true,
            rolesHabilitesDerogation: ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN']
          };
        }

        if (recruit.carreMagiquePointsConformes < seuilCM) {
          return {
            autorise: false,
            messageBlocage: `Verrou Poka-Yoke : Score Carré Magique insuffisant (${recruit.carreMagiquePointsConformes}/16 points, minimum requis : ${seuilCM}).`,
            messageBlocageEn: `Poka-Yoke Lock: Insufficient Magic Square score (${recruit.carreMagiquePointsConformes}/16 points, minimum required: ${seuilCM}).`,
            messageBlocageAr: `إقفال وقائي : نقطة المربع السحري غير كافية (${recruit.carreMagiquePointsConformes}/16، الحد الأدنى المطلوب : ${seuilCM}).`,
            derogationPossible: true,
            rolesHabilitesDerogation: ['RESPONSABLE_PRODUCTION', 'QUALITE', 'ADMIN']
          };
        }

        return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
      }

      case 'MODIFICATION_PARAMETRE': {
        const estHabilite = currentUser.role === 'REFERENT_LEARNING' || currentUser.role === 'ADMIN';
        if (!estHabilite) {
          return {
            autorise: false,
            messageBlocage: 'Verrou Poka-Yoke : Seuls le Référent Learning et l’Administrateur sont habilités à modifier les paramètres directeurs.',
            messageBlocageEn: 'Poka-Yoke Lock: Only the Learning Lead and System Administrator are authorized to modify master parameters.',
            messageBlocageAr: 'إقفال وقائي : المسؤول المرجعي للتكوين ومسؤول النظام فقط مؤهلان لتعديل الإعدادات المركزية.',
            derogationPossible: false,
            rolesHabilitesDerogation: []
          };
        }
        return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
      }

      case 'IMPORT_MASSE': {
        const estHabilite = currentUser.role === 'ADMINISTRATION' || currentUser.role === 'ADMIN';
        if (!estHabilite) {
          return {
            autorise: false,
            messageBlocage: 'Verrou Poka-Yoke : Seule l’Administration RH est habilitée à importer des recrues en masse.',
            messageBlocageEn: 'Poka-Yoke Lock: Only HR Administration is authorized to bulk import recruits.',
            messageBlocageAr: 'إقفال وقائي : إدارة الموارد البشرية فقط مخولة باستيراد لوائح المستفيدين بشكل جماعي.',
            derogationPossible: false,
            rolesHabilitesDerogation: []
          };
        }
        return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
      }

      default:
        return { autorise: true, derogationPossible: false, rolesHabilitesDerogation: [] };
    }
  }

  /**
   * Vérifie si l'utilisateur courant est habilité à accorder une dérogation
   */
  public static canGrantDerogation(currentUserRole: UserRole, authorizedRoles: UserRole[]): boolean {
    if (currentUserRole === 'ADMIN') return true;
    return authorizedRoles.includes(currentUserRole);
  }
}
