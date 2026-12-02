/**
 * LEONI QualiTrack - Moteur d'évaluation & Grilles initiales des Exercices Pratiques (Phase 2A)
 *
 * Règles strictes Phase 2A :
 * - Utilise exclusivement l'échelle provisoire NON_EVALUE / 0 / 25 / 50 / 75 / 100.
 * - N'invente aucune pondération officielle entre critères : seule une moyenne non pondérée
 *   des critères effectivement évalués est calculée et explicitement marquée comme indicative.
 * - Distingue strictement NON_EVALUE de 0 %.
 * - Proposition calculée :
 *     - INCOMPLETE si au moins un critère obligatoire est NON_EVALUE ;
 *     - A_REVOIR si au moins un critère critique est sous son niveau minimal requis ;
 *     - PRETE_POUR_VALIDATION si tous les critères obligatoires sont évalués et les exigences provisoires respectées.
 * - Grilles initiales marquées BROUILLON par défaut (grilles de démonstration à valider par LEONI).
 * - Aucune valeur technique inventée (tolérances, tensions, courants, paramètres de banc).
 * - Aucune donnée binaire (base64 / data URI image ou PDF) autorisée dans les métadonnées persistées.
 */

import {
  CompetencyLevel,
  EVALUATION_SCALE_VERSION,
  EvaluationValue,
  isCompetencyLevel,
  isEvaluationValue,
  meetsRequiredCompetencyLevel,
  normalizeBlockingMinLevel
} from '../types/evaluationScale';
import {
  DEFAULT_PRACTICAL_CRITICAL_MIN_LEVEL,
  PRACTICAL_DEMO_GRID_DISCLAIMER,
  PracticalExerciseAttempt,
  PracticalExerciseCriterionEvaluation,
  PracticalExerciseDefinition,
  PracticalExerciseEvaluationSummary,
  PracticalExerciseEvidenceMetadata,
  PracticalExerciseFamily,
  PracticalExerciseProposedOutcome
} from '../types/practicalExercises';

const BINARY_DATA_URI_REGEX = /data:(?:(?:image|video|audio)\/[^;,\s]+|application\/(?:pdf|octet-stream));base64,/i;

/**
 * Grilles initiales de démonstration pour les 3 familles (statut BROUILLON par défaut).
 * Administrables via le repository sans duplication dans les composants React.
 * IMPORTANT : exemples de prototype uniquement — ne constituent pas des instructions opératoires LEONI officielles.
 */
export const INITIAL_PRACTICAL_EXERCISE_DEFINITIONS: PracticalExerciseDefinition[] = [
  // =========================================================================
  // 1. ENRUBANNAGE (TAPING)
  // =========================================================================
  {
    id: 'ex-taping-01',
    famille: 'TAPING',
    code: 'EX-TAPING-01',
    versionGrille: '1.0.0-draft',
    statut: 'BROUILLON',
    dateCreation: '2026-11-30T08:00:00.000Z',
    mentionValidationMetier: PRACTICAL_DEMO_GRID_DISCLAIMER,
    titre: {
      fr: 'Enrubannage de branche de faisceau (grille de démonstration)',
      en: 'Harness Branch Taping (demonstration rubric)',
      ar: 'لف شريط فرع الحزمة الكهربائية (شبكة تجريبية)'
    },
    objectifPedagogique: {
      fr: 'Observer la capacité de l’apprenant à préparer et réaliser un enrubannage propre et régulier conformément à la consigne de l’exercice fournie par le formateur.',
      en: 'Observe the trainee’s ability to prepare and apply clean, uniform taping in accordance with the exercise instructions provided by the trainer.',
      ar: 'ملاحظة قدرة المتدرب على تحضير وتنفيذ لف شريط نظيف ومنتظم وفق تعليمات التمرين المقدمة من المؤطر.'
    },
    consignesSecurite: [
      {
        fr: 'Porter les EPI requis dans l’atelier école et maintenir la zone de travail dégagée (5S).',
        en: 'Wear required school-workshop PPE and keep the work area clear (5S).',
        ar: 'ارتداء معدات الحماية الفردية المطلوبة في ورشة المدرسة والحفاظ على نظافة وترتيب مكان العمل.'
      },
      {
        fr: 'Utiliser uniquement l’outillage de coupe autorisé par le formateur sans endommager l’isolant des fils.',
        en: 'Use only trainer-authorized cutting tools without nicking wire insulation.',
        ar: 'استعمال أدوات القص المرخصة من المؤطر فقط دون إتلاف عازل الأسلاك.'
      }
    ],
    prerequisSecurite: [
      {
        fr: 'Briefing sécurité atelier effectué et validation visuelle du poste par le formateur.',
        en: 'Workshop safety briefing completed and workstation visually checked by the trainer.',
        ar: 'إتمام التوعية بالسلامة المهنية والتحقق البصري للمؤطر من جاهزية مكان العمل.'
      },
      {
        fr: 'Consigne visuelle ou fiche d’exercice de démonstration présentée avant démarrage.',
        en: 'Visual instruction or demonstration exercise sheet presented before starting.',
        ar: 'عرض بطاقة التمرين التوضيحية قبل بدء التطبيق.'
      }
    ],
    criteres: [
      {
        id: 'tap-c01',
        code: 'TAP-01',
        ordre: 1,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Respect des consignes et de la sécurité',
          en: 'Compliance with instructions and safety rules',
          ar: 'احترام التعليمات وقواعد السلامة'
        },
        consigneObservable: {
          fr: 'Port des EPI, posture adaptée, respect des règles 5S et manipulation sûre des outils mis à disposition.',
          en: 'PPE worn properly, safe posture, 5S discipline maintained, and safe handling of provided tools.',
          ar: 'ارتداء معدات الحماية، وضعية عمل آمنة، الحفاظ على التنظيم واستعمال آمن للأدوات.'
        }
      },
      {
        id: 'tap-c02',
        code: 'TAP-02',
        ordre: 2,
        obligatoire: true,
        critique: false,
        niveauMinimalRequis: 75,
        libelle: {
          fr: 'Choix et préparation du matériel',
          en: 'Material selection and preparation',
          ar: 'اختيار وتحضير المواد والأدوات'
        },
        consigneObservable: {
          fr: 'Sélection du type de ruban demandé par la consigne, vérification de l’état du rouleau et positionnement propre des fils avant démarrage.',
          en: 'Selects the tape type specified in the instruction, checks roll condition, and aligns wires cleanly before starting.',
          ar: 'اختيار نوع الشريط المطلوب في التعليمة، التحقق من حالة اللفة وترتيب الأسلاك قبل البدء.'
        }
      },
      {
        id: 'tap-c03',
        code: 'TAP-03',
        ordre: 3,
        obligatoire: true,
        critique: false,
        niveauMinimalRequis: 75,
        libelle: {
          fr: 'Sens et régularité de l’enrubannage',
          en: 'Taping direction and regularity',
          ar: 'اتجاه وانتظام لف الشريط'
        },
        consigneObservable: {
          fr: 'Enroulement continu dans le sens demandé par l’exercice avec un pas régulier sur toute la longueur traitée.',
          en: 'Continuous wrapping in the requested direction with consistent pitch along the covered section.',
          ar: 'لف متواصل في الاتجاه المطلوب بوتيرة منتظمة على طول المقطع المحدد.'
        }
      },
      {
        id: 'tap-c04',
        code: 'TAP-04',
        ordre: 4,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Recouvrement selon la consigne de l’exercice',
          en: 'Overlap in accordance with exercise instruction',
          ar: 'نسبة التغطية وفق تعليمة التمرين'
        },
        consigneObservable: {
          fr: 'Respect du recouvrement indiqué sur la fiche d’exercice du formateur, sans zone découverte non prévue.',
          en: 'Follows the overlap specified on the trainer’s exercise sheet with no unintended exposed wire gaps.',
          ar: 'احترام التغطية المحددة في بطاقة التمرين دون ترك فراغات غير مسموح بها.'
        }
      },
      {
        id: 'tap-c05',
        code: 'TAP-05',
        ordre: 5,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Absence de plis, tension excessive ou fils pincés',
          en: 'Absence of creases, excessive tension, or pinched wires',
          ar: 'انعدام الطيات أو الشد المفرط أو انضغاط الأسلاك'
        },
        consigneObservable: {
          fr: 'Ruban appliqué à plat sans vrillage, faisceau souple sans contrainte excessive ni fil coincé ou blessé.',
          en: 'Tape applied smoothly without twisting; harness remains flexible with no over-tensioning or pinched/damaged wires.',
          ar: 'تطبيق الشريط بشكل مستوٍ دون التواء أو شد مفرط أو ضغط وإتلاف للأسلاك.'
        }
      },
      {
        id: 'tap-c06',
        code: 'TAP-06',
        ordre: 6,
        obligatoire: true,
        critique: false,
        niveauMinimalRequis: 75,
        libelle: {
          fr: 'Finition et contrôle final',
          en: 'Finishing and final visual check',
          ar: 'الإنهاء والمراقبة البصرية النهائية'
        },
        consigneObservable: {
          fr: 'Arrêt propre de l’extrémité du ruban sans décollement, retrait des chutes et autocontrôle visuel complet avant remise.',
          en: 'Clean tape end termination with no lifting, scrap cleared, and complete visual self-check before handover.',
          ar: 'إنهاء محكم لطرف الشريط دون انفصال، إزالة البقايا وإجراء فحص بصري ذاتي كامل.'
        }
      }
    ]
  },

  // =========================================================================
  // 2. INSERTION DE BORNES & VERROUILLAGE (TERMINAL_INSERTION)
  // =========================================================================
  {
    id: 'ex-insertion-01',
    famille: 'TERMINAL_INSERTION',
    code: 'EX-INSERTION-01',
    versionGrille: '1.0.0-draft',
    statut: 'BROUILLON',
    dateCreation: '2026-11-30T08:00:00.000Z',
    mentionValidationMetier: PRACTICAL_DEMO_GRID_DISCLAIMER,
    titre: {
      fr: 'Insertion de bornes & verrouillage connecteur (grille de démonstration)',
      en: 'Terminal Insertion & Connector Locking (demonstration rubric)',
      ar: 'إدخال المرابط وتقفيل الموصلات (شبكة تجريبية)'
    },
    objectifPedagogique: {
      fr: 'Observer la précision du geste d’insertion de borne dans un connecteur, la maîtrise du verrouillage primaire/secondaire et le réflexe de contrôle Push-Pull.',
      en: 'Observe accuracy of terminal insertion into a connector housing, mastery of primary/secondary locking, and the Push-Pull check reflex.',
      ar: 'ملاحظة دقة إدخال المربط داخل الموصل، إتقان القفل الأولي والثانوي ورد فعل فحص السحب اليدوي.'
    },
    consignesSecurite: [
      {
        fr: 'Manipuler les bornes métalliques avec précaution afin d’éviter toute coupure ou déformation des languettes.',
        en: 'Handle metal terminals carefully to avoid finger cuts or bending retention lances.',
        ar: 'التعامل بحذر مع المرابط المعدنية لتفادي الجروح أو اعوجاج ألسنة التثبيت.'
      },
      {
        fr: 'Ne jamais forcer l’insertion d’une borne résistante : arrêter le geste et alerter le formateur.',
        en: 'Never force a binding terminal: stop immediately and notify the trainer.',
        ar: 'عدم دفع أي مربط يبدي مقاومة بالقوة: التوقف الفوري وإشعار المؤطر.'
      }
    ],
    prerequisSecurite: [
      {
        fr: 'Plan d’affectation des voies (cavités) et connecteur de démonstration fournis par le formateur.',
        en: 'Cavity mapping sheet and demonstration connector provided by the trainer.',
        ar: 'توفير مخطط التجاويف وموصل التمرين التجريبي من طرف المؤطر.'
      },
      {
        fr: 'Vérification préalable de la propreté du poste et de l’intégrité des pièces d’exercice.',
        en: 'Pre-check of workstation cleanliness and exercise component integrity.',
        ar: 'التحقق المسبق من نظافة مكان العمل وسلامة قطع التمرين.'
      }
    ],
    criteres: [
      {
        id: 'ins-c01',
        code: 'INS-01',
        ordre: 1,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Identification du fil, de la cavité et du connecteur',
          en: 'Wire, cavity, and connector identification',
          ar: 'تحديد السلك والتجويف والموصل بشكل صحيح'
        },
        consigneObservable: {
          fr: 'Vérification visuelle de la référence connecteur, de la couleur/repère du fil et du numéro de cavité avant toute insertion.',
          en: 'Visual verification of connector reference, wire color/ID, and target cavity number prior to insertion.',
          ar: 'التحقق البصري من مرجع الموصل، لون السلك ورقم التجويف قبل الإدخال.'
        }
      },
      {
        id: 'ins-c02',
        code: 'INS-02',
        ordre: 2,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Contrôle du sertissage et de l’état de la borne',
          en: 'Crimping and terminal condition inspection',
          ar: 'فحص الكبس وحالة المربط قبل الإدخال'
        },
        consigneObservable: {
          fr: 'Inspection visuelle de la borne avant insertion : absence de borne tordue, brins hors fût ou isolant endommagé.',
          en: 'Visual check before insertion: no bent terminal, stray strands, or damaged wire insulation.',
          ar: 'فحص بصري للمربط قبل الإدخال للتأكد من عدم اعوجاجه أو وجود شعيرات بارزة أو تلف بالعازل.'
        }
      },
      {
        id: 'ins-c03',
        code: 'INS-03',
        ordre: 3,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Orientation et insertion axiale',
          en: 'Orientation and axial insertion',
          ar: 'التوجيه الصحيح والإدخال المحوري'
        },
        consigneObservable: {
          fr: 'Alignement correct du détrompeur de la borne et introduction droite dans l’axe de la cavité sans biais.',
          en: 'Correct terminal polarization orientation and straight axial entry into the cavity without tilting.',
          ar: 'احترام اتجاه المربط وإدخاله بشكل مستقيم داخل محور التجويف دون ميلان.'
        }
      },
      {
        id: 'ins-c04',
        code: 'INS-04',
        ordre: 4,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Verrouillage primaire',
          en: 'Primary locking engagement',
          ar: 'تثبيت القفل الأولي'
        },
        consigneObservable: {
          fr: 'Enfoncement complet jusqu’à l’engagement franc du verrouillage primaire dans le boîtier selon le type de connecteur.',
          en: 'Full seating until positive primary lock engagement inside the housing per connector design.',
          ar: 'إدخال كامل حتى انغلاق القفل الأولي بإحكام داخل هيكل الموصل.'
        }
      },
      {
        id: 'ins-c05',
        code: 'INS-05',
        ordre: 5,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Contrôle Push-Pull',
          en: 'Push-Pull verification check',
          ar: 'اختبار الدفع والسحب اليدوي (Push-Pull)'
        },
        consigneObservable: {
          fr: 'Réalisation systématique du geste de poussée puis traction manuelle modérée après chaque insertion afin de détecter tout recul de borne.',
          en: 'Systematic push then gentle manual pull check immediately after each insertion to detect any terminal back-out.',
          ar: 'تنفيذ حركة الدفع ثم السحب اليدوي الخفيف مباشرة بعد كل إدخال لاكتشاف أي ارتداد للمربط.'
        }
      },
      {
        id: 'ins-c06',
        code: 'INS-06',
        ordre: 6,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Verrouillage secondaire / TPA lorsque applicable',
          en: 'Secondary lock / TPA engagement when applicable',
          ar: 'تثبيت القفل الثانوي (TPA) عند الاقتضاء'
        },
        consigneObservable: {
          fr: 'Mise en place affleurante et complète du verrouillage secondaire (TPA/peigne) sans forcer lorsque le connecteur en est équipé.',
          en: 'Flush, complete engagement of secondary lock (TPA/comb) without forcing whenever equipped on the connector.',
          ar: 'إغلاق القفل الثانوي بشكل مستوٍ وكامل دون ضغط مفرط عندما يكون متوفراً بالموصل.'
        }
      },
      {
        id: 'ins-c07',
        code: 'INS-07',
        ordre: 7,
        obligatoire: true,
        critique: false,
        niveauMinimalRequis: 75,
        libelle: {
          fr: 'Contrôle visuel final',
          en: 'Final visual inspection',
          ar: 'الفحص البصري النهائي'
        },
        consigneObservable: {
          fr: 'Relecture finale des voies occupées, de l’alignement des bornes côté face avant et de l’intégrité générale du connecteur.',
          en: 'Final review of populated cavities, front-face terminal alignment, and overall connector integrity.',
          ar: 'مراجعة نهائية للتجاويف المملوءة، استقامة المرابط من الواجهة الأمامية وسلامة الموصل.'
        }
      }
    ]
  },

  // =========================================================================
  // 3. TESTS ÉLECTRIQUES (ELECTRICAL_TEST)
  // =========================================================================
  {
    id: 'ex-elec-01',
    famille: 'ELECTRICAL_TEST',
    code: 'EX-ELEC-01',
    versionGrille: '1.0.0-draft',
    statut: 'BROUILLON',
    dateCreation: '2026-11-30T08:00:00.000Z',
    mentionValidationMetier: {
      fr: 'Grille de démonstration à valider par LEONI — ne remplace en aucun cas une instruction opératoire validée ni une habilitation réelle au banc de test électrique.',
      en: 'Demonstration rubric pending LEONI validation — never replaces an officially validated work instruction or real electrical test bench authorization.',
      ar: 'شبكة تجريبية بانتظار مصادقة ليوني — لا تعوض بأي حال تعليمة عمل رسمية أو تأهيلاً فعلياً لمنصة الاختبار الكهربائي.'
    },
    titre: {
      fr: 'Contrôle sur banc de test électrique (grille de démonstration)',
      en: 'Electrical Test Bench Operation (demonstration rubric)',
      ar: 'الاختبار على منصة الفحص الكهربائي (شبكة تجريبية)'
    },
    objectifPedagogique: {
      fr: 'Observer le respect de la séquence encadrée d’utilisation d’un banc de test électrique (préparation, raccordement, lecture, isolement de défaut et traçabilité), strictement sur la base d’une procédure LEONI validée au poste.',
      en: 'Observe adherence to the supervised electrical test bench sequence (preparation, mating, result reading, defect isolation, and traceability), strictly grounded in a validated LEONI station procedure.',
      ar: 'ملاحظة احترام التسلسل المؤطر لاستعمال منصة الاختبار الكهربائي (التحضير، التوصيل، قراءة النتيجة، عزل العيوب والتتبع) حصرياً وفق إجراء ليوني مصادق عليه.'
    },
    consignesSecurite: [
      {
        fr: 'AVERTISSEMENT : Cet écran ne dispense pas une formation technique électrique. Toute manipulation réelle sur banc doit suivre exclusivement le document opératoire LEONI validé et être encadrée par un formateur habilité.',
        en: 'WARNING: This prototype screen does not teach electrical testing. Any real bench operation must strictly follow the validated LEONI work instruction under authorized trainer supervision.',
        ar: 'تحذير: هذه الشاشة التجريبية لا تعوض التكوين الكهربائي الرسمي. يجب تنفيذ أي اختبار فعلي حصرياً وفق وثيقة ليوني المصادق عليها وتحت إشراف مؤطر مؤهل.'
      },
      {
        fr: 'Ne jamais contourner un dispositif de sécurité du banc, ni intervenir sur une anomalie électrique sans autorisation.',
        en: 'Never bypass bench safety interlocks or intervene on an electrical anomaly without authorization.',
        ar: 'يُمنع تجاوز أنظمة الأمان بالمنصة أو التدخل عند حدوث خلل كهربائي دون ترخيص.'
      }
    ],
    prerequisSecurite: [
      {
        fr: 'Présence physique du formateur habilité et disponibilité de l’instruction opératoire LEONI validée au poste.',
        en: 'Physical presence of an authorized trainer and availability of the validated LEONI work instruction at the bench.',
        ar: 'الحضور الفعلي للمؤطر المؤهل وتوفر تعليمة العمل المصادق عليها من ليوني في مركز الاختبار.'
      },
      {
        fr: 'Vérification préalable de la conformité et de l’état opérationnel du banc par le responsable habilité.',
        en: 'Pre-verification of bench compliance and operational readiness by the authorized person.',
        ar: 'التحقق المسبق من جاهزية ومطابقة منصة الاختبار من طرف المسؤول المؤهل.'
      }
    ],
    criteres: [
      {
        id: 'elc-c01',
        code: 'ELC-01',
        ordre: 1,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Sécurité et préparation du banc',
          en: 'Safety and test bench preparation',
          ar: 'السلامة وتحضير منصة الاختبار'
        },
        consigneObservable: {
          fr: 'Vérification visuelle de la zone, des EPI, de l’état des contre-parties et de la propreté du banc avant toute mise en place.',
          en: 'Visual check of area, PPE, fixture counter-parts condition, and bench cleanliness before loading any harness.',
          ar: 'فحص بصري لمحيط العمل، معدات الحماية، حالة القوالب المقابلة ونظافة المنصة قبل البدء.'
        }
      },
      {
        id: 'elc-c02',
        code: 'ELC-02',
        ordre: 2,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Identification du faisceau et du programme d’essai',
          en: 'Harness and test program identification',
          ar: 'تحديد مرجع الحزمة وبرنامج الاختبار'
        },
        consigneObservable: {
          fr: 'Contrôle de la correspondance exacte entre la référence du faisceau et le programme sélectionné sur le banc selon l’instruction au poste.',
          en: 'Confirms exact match between the harness reference and the selected bench test program per station instruction.',
          ar: 'التحقق من التطابق التام بين مرجع الحزمة وبرنامج الاختبار المختار حسب التعليمة.'
        }
      },
      {
        id: 'elc-c03',
        code: 'ELC-03',
        ordre: 3,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Raccordement des connecteurs',
          en: 'Connector mating on test fixtures',
          ar: 'توصيل الموصلات في قوالب المنصة'
        },
        consigneObservable: {
          fr: 'Insertion douce et correctement orientée de chaque connecteur dans sa contre-partie sans forcer ni tordre les broches.',
          en: 'Gentle, properly oriented insertion of each connector into its mating fixture without forcing or bending pins.',
          ar: 'توصيل سلس وباتجاه سليم لكل موصل داخل قالبه المقابل دون ضغط مفرط أو ثني الإبر.'
        }
      },
      {
        id: 'elc-c04',
        code: 'ELC-04',
        ordre: 4,
        obligatoire: true,
        critique: false,
        niveauMinimalRequis: 75,
        libelle: {
          fr: 'Exécution du test',
          en: 'Test sequence execution',
          ar: 'تنفيذ تسلسل الاختبار'
        },
        consigneObservable: {
          fr: 'Lancement et déroulement de la séquence d’essai conformément à l’instruction du poste, sans interruption intempestive.',
          en: 'Starts and completes the test sequence in accordance with station instructions without improper interruption.',
          ar: 'إطلاق وإتمام تسلسل الاختبار وفق تعليمات المركز دون مقاطعة غير مسموح بها.'
        }
      },
      {
        id: 'elc-c05',
        code: 'ELC-05',
        ordre: 5,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Lecture et interprétation du résultat',
          en: 'Reading and interpreting the test result',
          ar: 'قراءة وتفسير نتيجة الاختبار'
        },
        consigneObservable: {
          fr: 'Identification sans ambiguïté d’un résultat conforme ou non conforme affiché par le banc et des informations de localisation de défaut éventuelles.',
          en: 'Unambiguously distinguishes pass vs. fail results displayed by the bench and reads any defect location indicators.',
          ar: 'تمييز واضح بين النتيجة المطابقة وغير المطابقة المعروضة على المنصة وقراءة مؤشرات العيب.'
        }
      },
      {
        id: 'elc-c06',
        code: 'ELC-06',
        ordre: 6,
        obligatoire: true,
        critique: true,
        niveauMinimalRequis: 100,
        libelle: {
          fr: 'Réaction face à un défaut et isolement du produit',
          en: 'Defect response and non-conforming product isolation',
          ar: 'رد الفعل عند وجود عيب وعزل المنتوج غير المطابق'
        },
        consigneObservable: {
          fr: 'Application immédiate du réflexe d’arrêt/alerte, identification et mise en zone dédiée (zone rouge/TNC) de tout faisceau non conforme.',
          en: 'Immediate stop/alert reflex, identification, and quarantine of any non-conforming harness into the designated area.',
          ar: 'تطبيق رد فعل التوقف والإشعار الفوري، تمييز وعزل أي حزمة غير مطابقة في المنطقة المخصصة.'
        }
      },
      {
        id: 'elc-c07',
        code: 'ELC-07',
        ordre: 7,
        obligatoire: true,
        critique: false,
        niveauMinimalRequis: 75,
        libelle: {
          fr: 'Enregistrement et traçabilité du résultat',
          en: 'Result recording and traceability',
          ar: 'تسجيل النتيجة وضمان التتبع'
        },
        consigneObservable: {
          fr: 'Vérification de l’étiquetage, de l’enregistrement ou du tampon de contrôle prévu par la procédure du poste avant libération du faisceau.',
          en: 'Verifies required labeling, logging, or control marking per station procedure before releasing the harness.',
          ar: 'التحقق من وضع الملصق أو التسجيل المطلوب وفق إجراء المركز قبل تسليم الحزمة.'
        }
      }
    ]
  }
];

export class PracticalExerciseEngine {
  /**
   * Détecte si une chaîne contient un payload binaire base64 (image / PDF / média).
   */
  public static containsBinaryDataUri(value: unknown): boolean {
    if (typeof value === 'string') {
      return BINARY_DATA_URI_REGEX.test(value);
    }
    if (Array.isArray(value)) {
      return value.some((item) => this.containsBinaryDataUri(item));
    }
    if (value && typeof value === 'object') {
      return Object.values(value).some((v) => this.containsBinaryDataUri(v));
    }
    return false;
  }

  /**
   * Nettoie et valide les métadonnées de preuve afin de garantir l'absence totale de binaires base64.
   */
  public static sanitizeEvidenceMetadata(
    items: PracticalExerciseEvidenceMetadata[] | undefined
  ): PracticalExerciseEvidenceMetadata[] {
    if (!Array.isArray(items)) return [];

    return items.map((item) => {
      if (this.containsBinaryDataUri(item)) {
        throw new Error(
          'Stockage binaire interdit : les images ou PDF en base64 ne doivent jamais être enregistrés dans localStorage (métadonnées uniquement).'
        );
      }
      return {
        id: String(item.id || `ev-${Date.now()}`),
        type: item.type,
        nomFichier: String(item.nomFichier || 'reference-sans-nom').slice(0, 180),
        typeMime: item.typeMime ? String(item.typeMime).slice(0, 80) : undefined,
        tailleOctets:
          typeof item.tailleOctets === 'number' && Number.isFinite(item.tailleOctets)
            ? Math.max(0, Math.round(item.tailleOctets))
            : undefined,
        horodatage: item.horodatage || new Date().toISOString(),
        estIllustrationDemo: Boolean(item.estIllustrationDemo),
        description: item.description ? String(item.description).slice(0, 300) : undefined
      };
    });
  }

  /**
   * Crée la liste initiale d'évaluations de critères (tous à NON_EVALUE) pour un nouveau brouillon.
   */
  public static createInitialEvaluations(
    definition: PracticalExerciseDefinition
  ): PracticalExerciseCriterionEvaluation[] {
    return [...definition.criteres]
      .sort((a, b) => a.ordre - b.ordre)
      .map((c) => ({
        criterionId: c.id,
        criterionCode: c.code,
        niveauEvaluation: 'NON_EVALUE',
        observationFormateur: ''
      }));
  }

  /**
   * Clone profondément une définition afin de figer un instantané immuable dans la tentative.
   */
  public static cloneDefinitionSnapshot(
    definition: PracticalExerciseDefinition
  ): PracticalExerciseDefinition {
    return JSON.parse(JSON.stringify(definition)) as PracticalExerciseDefinition;
  }

  /**
   * Calcule la synthèse complète d'une tentative d'exercice pratique :
   * - distingue strictement NON_EVALUE de 0 % ;
   * - calcule une moyenne non pondérée strictement indicative sur les critères évalués uniquement ;
   * - détermine la proposition : INCOMPLETE / A_REVOIR / PRETE_POUR_VALIDATION.
   */
  public static evaluateAttempt(
    definition: PracticalExerciseDefinition,
    evaluations: PracticalExerciseCriterionEvaluation[],
    params?: {
      /** Seuil provisoire global optionnel pour les critères critiques (par défaut : niveauMinimalRequis du critère ou 100) */
      niveauMinCritereCritiqueOverride?: CompetencyLevel;
    }
  ): PracticalExerciseEvaluationSummary {
    const evalById = new Map<string, PracticalExerciseCriterionEvaluation>();
    for (const ev of evaluations) {
      evalById.set(ev.criterionId, ev);
    }

    const orderedCriteria = [...definition.criteres].sort((a, b) => a.ordre - b.ordre);
    const totalCriteres = orderedCriteria.length;

    let criteresEvaluesCount = 0;
    let criteresNonEvaluesCount = 0;
    let criteresAZeroCount = 0;
    let sumEvaluatedLevels = 0;

    const criteresObligatoiresNonEvalues: PracticalExerciseEvaluationSummary['criteresObligatoiresNonEvalues'] = [];
    const criteresCritiquesSousSeuil: PracticalExerciseEvaluationSummary['criteresCritiquesSousSeuil'] = [];

    const overrideMin =
      params?.niveauMinCritereCritiqueOverride !== undefined
        ? normalizeBlockingMinLevel(params.niveauMinCritereCritiqueOverride)
        : undefined;

    for (const crit of orderedCriteria) {
      const ev = evalById.get(crit.id);
      const rawLevel = ev?.niveauEvaluation;
      const level: EvaluationValue = isEvaluationValue(rawLevel) ? rawLevel : 'NON_EVALUE';

      if (level === 'NON_EVALUE') {
        criteresNonEvaluesCount += 1;
        if (crit.obligatoire) {
          criteresObligatoiresNonEvalues.push({
            criterionId: crit.id,
            code: crit.code,
            libelle: crit.libelle
          });
        }
      } else {
        criteresEvaluesCount += 1;
        sumEvaluatedLevels += level;
        if (level === 0) {
          criteresAZeroCount += 1;
        }
      }

      if (crit.critique) {
        const requiredLevel: CompetencyLevel =
          overrideMin !== undefined
            ? overrideMin
            : isCompetencyLevel(crit.niveauMinimalRequis)
            ? crit.niveauMinimalRequis
            : DEFAULT_PRACTICAL_CRITICAL_MIN_LEVEL;

        // Un critère critique évalué sous son seuil requis est signalé.
        // S'il est NON_EVALUE, il est également en défaut de conformité critique.
        if (!meetsRequiredCompetencyLevel(level, requiredLevel)) {
          criteresCritiquesSousSeuil.push({
            criterionId: crit.id,
            code: crit.code,
            libelle: crit.libelle,
            niveauActuel: level,
            niveauRequis: requiredLevel
          });
        }
      }
    }

    const completudePourcent =
      totalCriteres > 0 ? Math.round((criteresEvaluesCount / totalCriteres) * 100) : 0;

    const scoreMoyenIndicatifPourcent =
      criteresEvaluesCount > 0
        ? Math.round((sumEvaluatedLevels / criteresEvaluesCount) * 10) / 10
        : null;

    let propositionCalculee: PracticalExerciseProposedOutcome;
    let explicationProposition: PracticalExerciseEvaluationSummary['explicationProposition'];

    if (criteresObligatoiresNonEvalues.length > 0) {
      const codes = criteresObligatoiresNonEvalues.map((c) => c.code).join(', ');
      propositionCalculee = 'INCOMPLETE';
      explicationProposition = {
        fr: `${criteresObligatoiresNonEvalues.length} critère(s) obligatoire(s) restent « Non évalué » (${codes}). Complétez l’évaluation avant validation formateur.`,
        en: `${criteresObligatoiresNonEvalues.length} mandatory criterion(s) remain "Not evaluated" (${codes}). Complete the evaluation before trainer validation.`,
        ar: `تبقى ${criteresObligatoiresNonEvalues.length} معايير إجبارية غير مقيّمة (${codes}). يرجى إتمام التقييم قبل مصادقة المؤطر.`
      };
    } else if (criteresCritiquesSousSeuil.length > 0) {
      const details = criteresCritiquesSousSeuil
        .map(
          (c) =>
            `${c.code} (${c.niveauActuel === 'NON_EVALUE' ? 'Non évalué' : `${c.niveauActuel}%`} / ${c.niveauRequis}% requis)`
        )
        .join(', ');
      propositionCalculee = 'A_REVOIR';
      explicationProposition = {
        fr: `${criteresCritiquesSousSeuil.length} critère(s) critique(s) sous le niveau minimal requis [${details}]. Reprise guidée recommandée.`,
        en: `${criteresCritiquesSousSeuil.length} critical criterion(s) below the required minimum level [${details}]. Guided rework recommended.`,
        ar: `${criteresCritiquesSousSeuil.length} معيار(ات) حرجة دون المستوى الأدنى المطلوب [${details}]. يوصى بإعادة التمرين.`
      };
    } else {
      propositionCalculee = 'PRETE_POUR_VALIDATION';
      explicationProposition = {
        fr: 'Tous les critères obligatoires sont évalués et les exigences provisoires sur les critères critiques sont respectées. Prête pour décision humaine du formateur (ne constitue pas une qualification production).',
        en: 'All mandatory criteria are evaluated and provisional critical-criterion requirements are met. Ready for human trainer decision (does not constitute production qualification).',
        ar: 'تم تقييم جميع المعايير الإجبارية واستيفاء المتطلبات المؤقتة للمعايير الحرجة. جاهزة لقرار المؤطر البشري (لا تُعد تأهيلاً للإنتاج).'
      };
    }

    return {
      evaluationScaleVersion: EVALUATION_SCALE_VERSION,
      totalCriteres,
      criteresEvaluesCount,
      criteresNonEvaluesCount,
      criteresAZeroCount,
      completudePourcent,
      scoreMoyenIndicatifPourcent,
      estMoyenneIndicativeNonPonderee: true,
      criteresObligatoiresNonEvalues,
      criteresCritiquesSousSeuil,
      propositionCalculee,
      explicationProposition
    };
  }

  /**
   * Vérifie si une tentative est considérée comme expirée à la date donnée.
   */
  public static isAttemptExpired(
    attempt: PracticalExerciseAttempt,
    nowIso: string = new Date().toISOString()
  ): boolean {
    if (!attempt.dateExpiration) return false;
    const expTime = Date.parse(attempt.dateExpiration);
    const nowTime = Date.parse(nowIso);
    if (!Number.isFinite(expTime) || !Number.isFinite(nowTime)) return false;
    return expTime < nowTime;
  }

  /**
   * Sélectionne la dernière tentative valide pour une recrue (et éventuellement un exercice ou une famille) :
   * - exclut les brouillons (BROUILLON) ;
   * - exclut les annulations (ANNULEE) ;
   * - exclut les tentatives dont la décision humaine n'est pas VALIDE_FORMATEUR (ex: REPRISE_DEMANDEE) ;
   * - exclut les tentatives expirées ;
   * - exclut une tentative remplacée par une nouvelle version ultérieure clôturée/valide.
   */
  public static selectLatestValidAttempt(
    attempts: PracticalExerciseAttempt[],
    options?: {
      recrueId?: string;
      exerciseId?: string;
      famille?: PracticalExerciseFamily;
      nowIso?: string;
    }
  ): PracticalExerciseAttempt | null {
    const nowIso = options?.nowIso || new Date().toISOString();

    const scoped = attempts.filter((a) => {
      if (options?.recrueId && a.recrueId !== options.recrueId) return false;
      if (options?.exerciseId && a.exerciseId !== options.exerciseId) return false;
      if (options?.famille && a.famille !== options.famille) return false;
      return true;
    });

    // Identifier les tentatives explicitement remplacées par une version ultérieure non annulée et clôturée
    const supersededIds = new Set<string>();
    for (const a of scoped) {
      if (a.tentativePrecedenteId && a.statut === 'COMPLETE') {
        supersededIds.add(a.tentativePrecedenteId);
      }
    }

    const candidates = scoped.filter((a) => {
      if (a.statut !== 'COMPLETE') return false;
      if (a.decisionHumaine.decision !== 'VALIDE_FORMATEUR') return false;
      if (a.propositionCalculee !== 'PRETE_POUR_VALIDATION') return false;
      if (this.isAttemptExpired(a, nowIso)) return false;
      if (supersededIds.has(a.id)) return false;
      return true;
    });

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      const dateA = Date.parse(a.dateCloture || a.horodatageDerniereModification || a.dateDebut) || 0;
      const dateB = Date.parse(b.dateCloture || b.horodatageDerniereModification || b.dateDebut) || 0;
      if (dateB !== dateA) return dateB - dateA;
      return (b.versionTentative || 1) - (a.versionTentative || 1);
    });

    return candidates[0];
  }
}
