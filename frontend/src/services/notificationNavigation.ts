import type { WorkspaceType } from '../types';

export function getNotificationDestination(type: string, workspaceType?: WorkspaceType, dedupeKey?: string | null): string | null {
  const normalized = type.toUpperCase();
  const buildingTarget = dedupeKey?.match(/^bldg:(announcement|document|meeting|vote):([^:]+):/i);
  if (workspaceType === 'BUILDING' && buildingTarget) {
    const [, targetType, targetId] = buildingTarget;
    const params = new URLSearchParams();
    if (targetType.toLowerCase() === 'announcement') params.set('announcementId', targetId);
    if (targetType.toLowerCase() === 'document') params.set('documentId', targetId);
    if (targetType.toLowerCase() === 'meeting') params.set('meetingId', targetId);
    if (targetType.toLowerCase() === 'vote') params.set('voteId', targetId);
    const route = targetType.toLowerCase() === 'announcement' ? '/app/buildings/announcements'
      : targetType.toLowerCase() === 'document' ? '/app/buildings/documents'
        : '/app/buildings/meetings';
    return `${route}?${params.toString()}`;
  }
  if (workspaceType === 'LIVING') {
    const debtPayment = dedupeKey?.match(/^living:debt-payment:([^:]+):/i);
    if (debtPayment) {
      const paymentId = debtPayment[1];
      return `/app/living/debts?settlementId=${encodeURIComponent(paymentId)}`;
    }
    if (/TASK|CHORE/.test(normalized)) return '/app/living/tasks';
    if (/BILL/.test(normalized)) return '/app/living/bills';
    if (/REMINDER/.test(normalized)) return '/app/living/reminders';
    if (/CHAT/.test(normalized)) return '/app/living/chat';
    if (/DISCUSSION|COMMUNITY|RULE/.test(normalized)) return /RULE/.test(normalized) ? '/app/living/rules' : '/app/living/discussions';
    if (/SHOPPING/.test(normalized)) return '/app/living/shopping';
    if (/EXPENSE/.test(normalized)) return '/app/living/expenses';
    if (/DEBT|SETTLEMENT/.test(normalized)) return '/app/living/debts';
    if (/MAINTENANCE|SERVICE_REQUEST|FACILITY/.test(normalized)) return /FACILITY/.test(normalized) ? '/app/living/amenities' : '/app/living/maintenance';
    if (/CALENDAR/.test(normalized)) return '/app/living/calendar';
  }
  if (workspaceType === 'BUILDING') {
    if (/ANNOUNCEMENT/.test(normalized)) return '/app/buildings/announcements';
    if (/CALENDAR|MEETING|VOTE/.test(normalized)) return /MEETING|VOTE/.test(normalized) ? '/app/buildings/meetings' : '/app/buildings/calendar';
    if (/MAINTENANCE|INTERVENTION/.test(normalized)) return '/app/buildings/maintenance';
    if (/PROVIDER_ASSIGNMENT/.test(normalized)) return /PROVIDER_ASSIGNMENT_REQUEST/.test(normalized) ? '/app/buildings/providers' : '/app/provider';
    if (/EXPENSE|CONTRIBUTION|PAYMENT/.test(normalized)) return '/app/buildings/contributions';
  }
  if (/^PROVIDER_ASSIGNMENT_(?:ACCEPTED|REJECTED|APPROVED|DECLINED)$/.test(normalized)) return '/app/provider';
  return null;
}
