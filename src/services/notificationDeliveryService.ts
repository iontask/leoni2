/**
 * LEONI QualiTrack - Phase 6 : Contrat NotificationDeliveryService & Implémentation In-App Locale
 *
 * RÈGLE IMPÉRATIVE PHASE 6 :
 * - Aucun envoi d'e-mail.
 * - Aucun appel réseau, aucun SMTP, aucun webhook.
 * - Aucun message « e-mail envoyé » ni faux statut de remise externe.
 * - Le contrat d'interface prépare uniquement l'architecture pour un futur backend réel.
 */

import { ALERTS_DEMO_NOTICE, CompetencyAlert } from '../types/alerts';

export type NotificationChannelMode = 'IN_APP_ONLY';

export interface NotificationDeliveryReceipt {
  channel: NotificationChannelMode;
  alertId: string;
  inAppVisible: boolean;
  emailSent: false;
  networkCallPerformed: false;
  recordedAt: string;
  notice: string;
}

export interface InAppNotificationBatchReceipt {
  channel: NotificationChannelMode;
  deliveredCount: number;
  emailSent: false;
  networkCallPerformed: false;
  recordedAt: string;
  noticeFr: string;
  receipts: NotificationDeliveryReceipt[];
}

/**
 * Contrat prévu pour un futur adaptateur backend (SMTP / Microsoft Graph / SAP).
 * En Phase 6, seule l'implémentation strictement locale In-App est active.
 */
export interface NotificationDeliveryService {
  readonly mode: NotificationChannelMode;
  readonly supportsEmailDelivery: false;
  getNotice(): string;
  publishInApp(
    alerts: CompetencyAlert[],
    technicalTimestampIso: string
  ): NotificationDeliveryReceipt[];
  deliverInAppNotifications(
    alerts: CompetencyAlert[],
    technicalTimestampIso: string
  ): InAppNotificationBatchReceipt;
}

/**
 * Implémentation Phase 6 : aucune communication réseau, aucun SMTP, aucun e-mail simulé.
 */
export class LocalInAppNotificationService implements NotificationDeliveryService {
  public readonly mode: NotificationChannelMode = 'IN_APP_ONLY';
  public readonly supportsEmailDelivery = false as const;

  public getNotice(): string {
    return ALERTS_DEMO_NOTICE.fr;
  }

  public publishInApp(
    alerts: CompetencyAlert[],
    technicalTimestampIso: string
  ): NotificationDeliveryReceipt[] {
    return alerts
      .filter((a) => a.status === 'ACTIVE' || a.status === 'ACKNOWLEDGED')
      .map((alert) => ({
        channel: 'IN_APP_ONLY',
        alertId: alert.id,
        inAppVisible: true,
        emailSent: false,
        networkCallPerformed: false,
        recordedAt: technicalTimestampIso,
        notice: ALERTS_DEMO_NOTICE.fr
      }));
  }

  public deliverInAppNotifications(
    alerts: CompetencyAlert[],
    technicalTimestampIso: string
  ): InAppNotificationBatchReceipt {
    const receipts = this.publishInApp(alerts, technicalTimestampIso);
    return {
      channel: 'IN_APP_ONLY',
      deliveredCount: receipts.length,
      emailSent: false,
      networkCallPerformed: false,
      recordedAt: technicalTimestampIso,
      noticeFr: ALERTS_DEMO_NOTICE.fr,
      receipts
    };
  }
}

export const localInAppNotificationService = new LocalInAppNotificationService();
