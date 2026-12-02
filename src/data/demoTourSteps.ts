/**
 * LEONI QualiTrack - Board Screen-Share Demo Mode Steps
 * Two-level interactive navigation:
 *  - Main Module Steps (← / →)
 *  - Interactive Sub-Features per module (↑ / ↓): automatically switches live tabs/modals & frames the real UI element
 */

import { AppModule } from '../components/layout/Sidebar';

export interface DemoSubFeature {
  id: string;
  label: string;
  detail: string;
  arrowTag: string;
  /** Primary live DOM element to frame & highlight on screen */
  targetSelector: string;
  /** Fallback element if a modal preview is closed */
  fallbackSelector?: string;
  /** Short cue telling the presenter what they can click live inside the frame */
  interactiveHint: string;
  /** Whether this feature automatically opens a live modal preview */
  hasModalPreview?: boolean;
  /** Optional interactive action button label (e.g., re-open preview or trigger live benchmark) */
  actionLabel?: string;
}

export interface DemoTourStep {
  id: string;
  stepIndex: number;
  badge: string;
  title: string;
  module: AppModule;
  targetSelector: string;
  arrowLabel: string;
  subFeatures: DemoSubFeature[];
  keyImpact: string;
}

export const DEMO_TOUR_STEPS: DemoTourStep[] = [
  {
    id: 'opening',
    stepIndex: 0,
    badge: 'Platform Overview',
    title: 'Multi-Plant Global Qualification Platform',
    module: 'DOSSIERS',
    targetSelector: '[data-demo-target="navbar-controls"]',
    arrowLabel: 'Multi-Site • Role-Based • EN / FR / AR',
    subFeatures: [
      {
        id: 'ov-1',
        label: '33-Day + 90-Day Digital Lifecycle',
        detail: 'Unifies Day-0 HR onboarding, 5-day wiring school, 28-day workstation coaching, dual sign-off, and D+90 requalification.',
        arrowTag: 'End-to-End 33d + 90d Lifecycle',
        targetSelector: '[data-demo-target="sidebar-lifecycle"]',
        fallbackSelector: '[data-demo-target="recruits-table"]',
        interactiveHint: 'Click any stage in the journey to jump directly into live data'
      },
      {
        id: 'ov-2',
        label: 'Multi-Plant & Role-Based Governance',
        detail: 'Instant plant switching and strict role permissions across HR, School Trainers, Shop-Floor Trainers, Production (RFM), Quality, and Executives.',
        arrowTag: 'Multi-Plant & Role Selector',
        targetSelector: '[data-demo-target="navbar-site-role"]',
        fallbackSelector: '[data-demo-target="navbar-controls"]',
        interactiveHint: 'Switch plant or user role live inside the frame'
      },
      {
        id: 'ov-3',
        label: 'Multilingual Ready (EN / FR / AR)',
        detail: 'Live language switching with full RTL Arabic support, engineered for rapid localization across global LEONI regions.',
        arrowTag: 'Instant EN / FR / AR Switch',
        targetSelector: '[data-demo-target="navbar-lang"]',
        fallbackSelector: '[data-demo-target="navbar-controls"]',
        interactiveHint: 'Switch EN / FR / AR (RTL) live right here'
      }
    ],
    keyImpact: 'One standardized IATF 16949 & VDA 6.3 platform across all LEONI plants'
  },
  {
    id: 'dossiers',
    stepIndex: 1,
    badge: 'Step 1 • Day 0',
    title: 'Recruit Files, OCR/AI Scan & SAP CSV Demo Adapter',
    module: 'DOSSIERS',
    targetSelector: '[data-demo-target="recruits-table"]',
    arrowLabel: 'OCR/AI Onboarding & SAP CSV Demo',
    subFeatures: [
      {
        id: 'dos-1',
        label: 'Cross-Plant CIN Duplicate Detection',
        detail: 'Automatically flags prior employment or existing records across other LEONI sites while tracking 33-day progress and file completeness.',
        arrowTag: 'Cross-Plant CIN Matching',
        targetSelector: '[data-demo-target="recruit-cross-plant"]',
        fallbackSelector: '[data-demo-target="recruits-table"]',
        interactiveHint: 'Click "View Details" on any row to inspect full dossier & CIN history'
      },
      {
        id: 'dos-2',
        label: 'Tablet Quick Entry & AI/OCR Scan',
        detail: 'Scan an operator ID card directly on a tablet to auto-extract, normalize fields with AI cleansing, and enforce legal minimum age.',
        arrowTag: 'OCR + AI ID Extraction',
        targetSelector: '[data-demo-target="modal-tablet-recruit"]',
        fallbackSelector: '[data-demo-target="btn-new-recruit"]',
        interactiveHint: 'Live Tablet Form open — test ID scan or step through the 3 onboarding tabs',
        hasModalPreview: true,
        actionLabel: 'Open Tablet OCR Form'
      },
      {
        id: 'dos-3',
        label: 'High-Volume Excel Mass Import',
        detail: 'Bulk-onboard entire recruitment waves in seconds with automated validation and error preview before commit.',
        arrowTag: 'Batch Excel Onboarding',
        targetSelector: '[data-demo-target="modal-mass-import"]',
        fallbackSelector: '[data-demo-target="btn-mass-import"]',
        interactiveHint: 'Live Mass Import open — test CSV simulation or high-capacity batch validation',
        hasModalPreview: true,
        actionLabel: 'Open Mass Import'
      },
      {
        id: 'dos-4',
        label: 'SAP CSV Demo Liaison & Privacy',
        detail: 'Reconcile temporary files with SAP Employee IDs via offline CSV batches (no direct SAP connection) while automatically masking CIN numbers for non-HR roles.',
        arrowTag: 'SAP CSV Demo & Role CIN Masking',
        targetSelector: '[data-demo-target="modal-sap-liaison"]',
        fallbackSelector: '[data-demo-target="btn-sap-liaison"]',
        interactiveHint: 'Live SAP CSV Demo Adapter open — export pending hires or import a reconciliation CSV',
        hasModalPreview: true,
        actionLabel: 'Open SAP CSV Demo Adapter'
      }
    ],
    keyImpact: 'Paperless HR onboarding with 100% file compliance before Day 1'
  },
  {
    id: 'ecole',
    stepIndex: 2,
    badge: 'Step 2 • Days 1–5',
    title: 'Wiring Training School',
    module: 'ECOLE',
    targetSelector: '[data-demo-target="school-content"]',
    arrowLabel: '5-Day School & Poka-Yoke Gate',
    subFeatures: [
      {
        id: 'eco-1',
        label: 'Daily Attendance & Group Tracking',
        detail: 'Digital roll-call across Days 1–5 per training cohort with real-time presence, lateness, and 1-tap "Mark All Present" control.',
        arrowTag: '5-Day Attendance Control',
        targetSelector: '[data-demo-target="school-content"]',
        fallbackSelector: '[data-demo-target="sidebar-ECOLE"]',
        interactiveHint: 'Tap attendance cells or "Mark All Present" live inside this grid'
      },
      {
        id: 'eco-2',
        label: 'Multilingual Training Materials',
        detail: 'Centralized wiring harness curriculum, 5S safety briefings, and standardized visual supports tracked by trainee consultation.',
        arrowTag: 'Standardized School Curriculum',
        targetSelector: '[data-demo-target="school-content"]',
        fallbackSelector: '[data-demo-target="sidebar-ECOLE"]',
        interactiveHint: 'Filter by Day 1–5 or open any wiring curriculum module live'
      },
      {
        id: 'eco-3',
        label: 'Theory & Practical Exam Engine',
        detail: 'Structured question bank and 3-mode test delivery (tablet, printable OMR, trainer quick entry) with automated pass scoring.',
        arrowTag: 'Theory & Practical Scoring',
        targetSelector: '[data-demo-target="school-content"]',
        fallbackSelector: '[data-demo-target="sidebar-ECOLE"]',
        interactiveHint: 'Launch a tablet exam or inspect trainee theory scores live'
      },
      {
        id: 'eco-4',
        label: 'School Decision & Poka-Yoke Gate',
        detail: 'Hard system lock preventing shop-floor assignment until required school days and passing grades (≥ 14/20) are validated.',
        arrowTag: 'Mandatory School Exit Gate',
        targetSelector: '[data-demo-target="school-content"]',
        fallbackSelector: '[data-demo-target="sidebar-ECOLE"]',
        interactiveHint: 'Review Pass / Retest / Fail verdicts and transfer controls live'
      }
    ],
    keyImpact: 'Zero unqualified trainees entering production lines'
  },
  {
    id: 'affectation',
    stepIndex: 3,
    badge: 'Step 3 • Day 6',
    title: 'Smart Workstation Assignment',
    module: 'AFFECTATION',
    targetSelector: '[data-demo-target="assignment-content"]',
    arrowLabel: 'Critical Station Gate (≥ 16/20)',
    subFeatures: [
      {
        id: 'aff-1',
        label: 'Smart Operator-to-Line Matching',
        detail: 'Matches trainees to production lines and customer segments based on school performance and workstation prerequisites.',
        arrowTag: 'Smart Line Matching',
        targetSelector: '[data-demo-target="assignment-content"]',
        fallbackSelector: '[data-demo-target="sidebar-AFFECTATION"]',
        interactiveHint: 'Inspect match scores, rationales, and assign operators live'
      },
      {
        id: 'aff-2',
        label: 'Initial vs. Critical Workstation Catalog',
        detail: 'Separates standard assembly boards from Critical Workstations (AGRF, High Voltage, Crimping, Electrical Test Bench).',
        arrowTag: 'Initial vs. Critical Stations',
        targetSelector: '[data-demo-target="assignment-content"]',
        fallbackSelector: '[data-demo-target="sidebar-AFFECTATION"]',
        interactiveHint: 'Browse Initial vs. Critical stations and open shop-floor needs'
      },
      {
        id: 'aff-3',
        label: 'Structured Practical Exercises (3 Families)',
        detail: 'Evaluates Taping, Terminal Insertion, and Electrical Test rubrics on the provisional 0/25/50/75/100% scale with draft saving, trainer sign-off, versioned history, and optional AI observation.',
        arrowTag: 'Practical Exercises (3 Families)',
        targetSelector: '[data-demo-target="assignment-content"]',
        fallbackSelector: '[data-demo-target="sidebar-AFFECTATION"]',
        interactiveHint: 'Select a trainee, choose one of the 3 practical families, and record a graded attempt live'
      },
      {
        id: 'aff-4',
        label: 'Hard Poka-Yoke Lock & Derogation',
        detail: 'Automatically blocks critical workstation assignment below 16/20 unless an authorized manager logs a time-bound derogation.',
        arrowTag: 'Critical Station Poka-Yoke ≥ 16/20',
        targetSelector: '[data-demo-target="assignment-content"]',
        fallbackSelector: '[data-demo-target="sidebar-AFFECTATION"]',
        interactiveHint: 'Inspect mandatory qualification rules & critical station locks'
      }
    ],
    keyImpact: 'Quality rules enforced directly in software, not on paper posters'
  },
  {
    id: 'suivi_poste',
    stepIndex: 4,
    badge: 'Step 4 • Days 7–28',
    title: '28-Day Follow-up & Digital Magic Square',
    module: 'SUIVI_POSTE',
    targetSelector: '[data-demo-target="workstation-content"]',
    arrowLabel: 'Daily To-Do & Magic Square (I / L / U)',
    subFeatures: [
      {
        id: 'sui-1',
        label: 'Daily Trainer To-Do Cockpit',
        detail: 'Touch-friendly tablet view allowing shop-floor trainers to log Quality (Q), Productivity (P), and defects in seconds.',
        arrowTag: 'Tablet Daily To-Do Cockpit',
        targetSelector: '[data-demo-target="workstation-content"]',
        fallbackSelector: '[data-demo-target="sidebar-SUIVI_POSTE"]',
        interactiveHint: 'Tap any operator card to log daily Q/P & defects live'
      },
      {
        id: 'sui-2',
        label: '4-Defects/Day Poka-Yoke Lock',
        detail: 'Exceeding 4 defects in a single day automatically triggers mandatory retraining/extension and blocks autonomous sign-off.',
        arrowTag: 'Auto-Lock > 4 Defects/Day',
        targetSelector: '[data-demo-target="workstation-pokayoke"]',
        fallbackSelector: '[data-demo-target="workstation-content"]',
        interactiveHint: 'Switch operators or inspect live Poka-Yoke defect alerts here'
      },
      {
        id: 'sui-3',
        label: 'Digital Magic Square (Levels I / L / U)',
        detail: 'Live weighted evaluation across Phases 1–3 (0.24 / 0.50 / 0.26) with immediate alerts on any blocking safety/quality NOK.',
        arrowTag: 'Weighted Magic Square I / L / U',
        targetSelector: '[data-demo-target="workstation-magic-square"]',
        fallbackSelector: '[data-demo-target="workstation-content"]',
        interactiveHint: 'Toggle OK / NOK criteria live to watch weighted I/L/U score recalculate'
      },
      {
        id: 'sui-4',
        label: 'Official Standardized Printable Canvas',
        detail: '1-click generation of the official LEONI audit-ready Magic Square sheet plus Excel benchmark comparison.',
        arrowTag: '1-Click Official Audit Canvas',
        targetSelector: '[data-demo-target="modal-official-canvas"]',
        fallbackSelector: '[data-demo-target="workstation-content"]',
        interactiveHint: 'Official printable LEONI Magic Square canvas open — scroll or print live',
        hasModalPreview: true,
        actionLabel: 'Open Official Canvas'
      }
    ],
    keyImpact: 'Early defect interception before scrap reaches customer lines'
  },
  {
    id: 'qualification',
    stepIndex: 5,
    badge: 'Step 5 • Day 33 & D+90',
    title: 'Dual Sign-Off, Audit Vault & 90-Day Requalification',
    module: 'QUALIFICATION',
    targetSelector: '[data-demo-target="qualif-content"]',
    arrowLabel: 'Dual Visa • Passport • D+90 Closed Square',
    subFeatures: [
      {
        id: 'qua-1',
        label: 'Demo Co-Validation (Quality + RFM)',
        detail: 'Production qualification requires demo visas (unauthenticated simulated roles) from both Quality and Production Management, captured in an immutable decision snapshot.',
        arrowTag: 'Demo Quality & Production Visa',
        targetSelector: '[data-demo-target="qualif-content"]',
        fallbackSelector: '[data-demo-target="sidebar-QUALIFICATION"]',
        interactiveHint: 'Select an operator to review Quality + RFM qualification status and snapshots'
      },
      {
        id: 'qua-2',
        label: 'Audit Vault & Qualification Passport',
        detail: 'Centralized evidence bundle and 1-click printable Individual Qualification Passport consolidating all 5 mandatory visas.',
        arrowTag: '5-Second Qualification Passport',
        targetSelector: '[data-demo-target="modal-passport"]',
        fallbackSelector: '[data-demo-target="qualif-content"]',
        interactiveHint: 'Inspect the audit evidence vault or preview the printable Qualification Passport',
        hasModalPreview: true,
        actionLabel: 'Preview Qualification Passport'
      },
      {
        id: 'qua-3',
        label: '90-Day Closed Square Requalification',
        detail: 'Automated D+90 excellence review across 7 weighted criteria—with instant Poka-Yoke downgrade to Level L on drift.',
        arrowTag: 'D+90 Closed Square & Auto-Downgrade',
        targetSelector: '[data-demo-target="qualif-content"]',
        fallbackSelector: '[data-demo-target="sidebar-QUALIFICATION"]',
        interactiveHint: 'Review D+90 due dates and test the 7-criteria Closed Square check live'
      },
      {
        id: 'qua-4',
        label: 'Configurable Validation Rights Matrix',
        detail: 'Defines signing and derogation authority separately for Initial vs. Critical Workstations with full audit logging.',
        arrowTag: 'Configurable Signing Rights Matrix',
        targetSelector: '[data-demo-target="qualif-content"]',
        fallbackSelector: '[data-demo-target="sidebar-QUALIFICATION"]',
        interactiveHint: 'Inspect role signing permissions for Initial vs. Critical stations'
      }
    ],
    keyImpact: 'OEM audit dossier retrieval in 5 seconds instead of 5 hours'
  },
  {
    id: 'indicateurs',
    stepIndex: 6,
    badge: 'Governance • KPIs',
    title: 'Role-Based Dashboards & Live Drilldown',
    module: 'INDICATEURS',
    targetSelector: '[data-demo-target="metrics-content"]',
    arrowLabel: 'Onboarding Funnel & Clickable KPIs',
    subFeatures: [
      {
        id: 'ind-1',
        label: 'Role-Adapted 5-KPI Views',
        detail: 'Tailored cockpits for Trainers (daily defects & alerts), Production (I/L/U readiness by segment), and Executive Leadership.',
        arrowTag: 'Trainer / Production / Executive Views',
        targetSelector: '[data-demo-target="metrics-role-views"]',
        fallbackSelector: '[data-demo-target="metrics-content"]',
        interactiveHint: 'Click between Trainer, Production Manager, and Executive views live'
      },
      {
        id: 'ind-2',
        label: 'Live Onboarding & Retention Funnel',
        detail: 'End-to-end conversion tracking from enrolled recruits to 5-day school pass, line assignment, and 28-day autonomy.',
        arrowTag: 'Real-Time Conversion & Attrition',
        targetSelector: '[data-demo-target="metrics-content"]',
        fallbackSelector: '[data-demo-target="sidebar-INDICATEURS"]',
        interactiveHint: 'Click any KPI figure in the executive cockpit to open its named list'
      },
      {
        id: 'ind-3',
        label: 'Click-to-Drilldown & CSV Export',
        detail: 'Click any KPI figure to immediately inspect the named operators behind the metric and export directly to CSV or PDF.',
        arrowTag: 'Clickable Named Operator Drilldown',
        targetSelector: '[data-demo-target="modal-metric-drilldown"]',
        fallbackSelector: '[data-demo-target="metrics-export-bar"]',
        interactiveHint: 'Live Named Operator Drilldown open — click any operator or export CSV',
        hasModalPreview: true,
        actionLabel: 'Open KPI Drilldown'
      }
    ],
    keyImpact: 'Real-time visibility from shop-floor line to international headquarters'
  },
  {
    id: 'parametrage',
    stepIndex: 7,
    badge: 'Governance • Scale',
    title: 'Zero-Code Multi-Country Configuration',
    module: 'PARAMETRAGE',
    targetSelector: '[data-demo-target="settings-thresholds"]',
    arrowLabel: 'Versioned Thresholds — Global Ready',
    subFeatures: [
      {
        id: 'par-1',
        label: 'Configurable Qualification Thresholds',
        detail: 'Adjust school duration, workstation cycle days, passing grades, and Magic Square cutoffs without IT development.',
        arrowTag: 'Zero-Code Business Thresholds',
        targetSelector: '[data-demo-target="settings-thresholds"]',
        fallbackSelector: '[data-demo-target="sidebar-PARAMETRAGE"]',
        interactiveHint: 'Review configurable industrial durations & passing score thresholds'
      },
      {
        id: 'par-2',
        label: 'Local Compliance & AI Controls',
        detail: 'Configure country-specific legal minimum working age, daily defect limits, and OCR/AI automation toggles.',
        arrowTag: 'Country Law & AI Feature Toggles',
        targetSelector: '[data-demo-target="settings-compliance"]',
        fallbackSelector: '[data-demo-target="settings-thresholds"]',
        interactiveHint: 'Inspect country legal age, defect limits, and AI feature flags'
      },
      {
        id: 'par-3',
        label: 'Versioned Governance History',
        detail: 'Every threshold modification requires a written justification and increments the audited configuration version.',
        arrowTag: 'Audited Parameter Versioning',
        targetSelector: '[data-demo-target="settings-versioning"]',
        fallbackSelector: '[data-demo-target="settings-thresholds"]',
        interactiveHint: 'Switch role to Learning Lead / Admin to test signed version updates'
      }
    ],
    keyImpact: 'Fast, low-cost global deployment across all LEONI regions'
  },
  {
    id: 'audit',
    stepIndex: 8,
    badge: 'Governance • Compliance',
    title: 'Local Prototype Audit Log (IATF / VDA Workflow Preview)',
    module: 'AUDIT',
    targetSelector: '[data-demo-target="audit-journal"]',
    arrowLabel: 'Local Append-Only Event Log',
    subFeatures: [
      {
        id: 'aud-1',
        label: 'Local Append-Only Event Traceability',
        detail: 'Logs every demo visa, derogation, Poka-Yoke block, document action, and parameter update in browser localStorage (prototype — not tamper-proof).',
        arrowTag: 'Local Append-Only Log',
        targetSelector: '[data-demo-target="audit-journal"]',
        fallbackSelector: '[data-demo-target="sidebar-AUDIT"]',
        interactiveHint: 'Scroll through timestamped local prototype audit events'
      },
      {
        id: 'aud-2',
        label: 'Full User & Plant Accountability',
        detail: 'Filter instantaneously by author, action type, date range, formal waivers, or HR sensitive data consultations.',
        arrowTag: 'Live Compliance Filters & Signatories',
        targetSelector: '[data-demo-target="audit-filters"]',
        fallbackSelector: '[data-demo-target="audit-journal"]',
        interactiveHint: 'Click "Waivers Only" or "Sensitive Data" to filter live'
      },
      {
        id: 'aud-3',
        label: 'Audit-Ready OEM PDF & CSV Export',
        detail: 'Generate auditor-ready PDF reports and full CSV extracts in one click for external OEM and VDA 6.3 audits.',
        arrowTag: 'Instant OEM Audit Export',
        targetSelector: '[data-demo-target="audit-export-bar"]',
        fallbackSelector: '[data-demo-target="audit-journal"]',
        interactiveHint: 'Click Export CSV or Auditor Report (PDF) live'
      },
      {
        id: 'aud-4',
        label: '20,000-Recruit High-Scale Benchmark (< 2s SLA)',
        detail: 'Proves enterprise plant-group scalability with live O(1) indexed search and KPI aggregation across 20,000 operator files.',
        arrowTag: 'Live 20k Recruits Benchmark',
        targetSelector: '[data-demo-target="audit-benchmark"]',
        fallbackSelector: '[data-demo-target="sidebar-AUDIT"]',
        interactiveHint: 'Click "Run Benchmark (20,000 Recruits)" live in front of the Board!',
        actionLabel: 'Run 20k Benchmark Live'
      }
    ],
    keyImpact: '100% traceability by design with proven 20,000-operator scalability'
  },
  {
    id: 'closing',
    stepIndex: 9,
    badge: 'Global Rollout',
    title: 'Pilot-to-Global Value Summary',
    module: 'INDICATEURS',
    targetSelector: '[data-demo-target="main-workspace"]',
    arrowLabel: '90-Day Reference Pilot → Global Rollout',
    subFeatures: [
      {
        id: 'cls-1',
        label: 'Zero-Defect Risk Mitigation',
        detail: 'Software-enforced Poka-Yoke gates, critical station locks, and digital Magic Square protect OEM quality.',
        arrowTag: 'Zero-Defect Poka-Yoke Protection',
        targetSelector: '[data-demo-target="sidebar-lifecycle"]',
        fallbackSelector: '[data-demo-target="main-workspace"]',
        interactiveHint: 'Every gate from Day 0 to D+90 is enforced in real time'
      },
      {
        id: 'cls-2',
        label: 'Measurable Shop-Floor & HR ROI',
        detail: 'AI/OCR onboarding, paperless tracking, 5-second audit retrieval, and early defect interception.',
        arrowTag: 'Hard Operational ROI in 90 Days',
        targetSelector: '[data-demo-target="metrics-content"]',
        fallbackSelector: '[data-demo-target="main-workspace"]',
        interactiveHint: 'Live plant executive KPIs ready for reference pilot tracking'
      },
      {
        id: 'cls-3',
        label: '90-Day Pilot to Global Rollout',
        detail: 'Multi-site, multilingual, zero-code configurable architecture ready to scale across LEONI Wiring Systems.',
        arrowTag: 'Reference Pilot → Global Footprint',
        targetSelector: '[data-demo-target="navbar-controls"]',
        fallbackSelector: '[data-demo-target="main-workspace"]',
        interactiveHint: 'Multi-plant, role-based, multilingual — ready for international rollout'
      }
    ],
    keyImpact: 'Ready for 90-day reference plant pilot and phased international rollout'
  }
];
