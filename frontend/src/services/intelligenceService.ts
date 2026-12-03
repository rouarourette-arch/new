/**
 * Intelligence Domain Service & Action Lifecycle Engine
 *
 * Implements strict lifecycle contracts:
 * PROPOSED -> APPROVED -> EXECUTED
 * Alternative states: REJECTED, FAILED
 *
 * When an approved action is executed, it invokes the corresponding backend
 * domain service. If no valid backend operation exists or an error occurs,
 * the action transitions to FAILED without simulated success.
 */

import { ProposedAction, ActionStatus } from '../types';
import { livingService } from './livingService';
import { buildingsService } from './buildingsService';

export interface ApproveActionDTO {
  actionId: string;
  reviewerName: string;
  notes?: string;
}

export interface RejectActionDTO {
  actionId: string;
  reviewerName: string;
  reason?: string;
}

export interface ExecuteActionDTO {
  actionId: string;
  executorName: string;
}

export const intelligenceService = {
  transitionStatus(current: ActionStatus, target: ActionStatus): boolean {
    const validTransitions: Record<ActionStatus, ActionStatus[]> = {
      PROPOSED: ['APPROVED', 'REJECTED'],
      APPROVED: ['EXECUTED', 'FAILED'],
      REJECTED: [],
      EXECUTED: [],
      FAILED: ['PROPOSED'], // Allowed to re-propose or retry
    };
    return (validTransitions[current] || []).includes(target);
  },

  async executeApprovedAction(action: ProposedAction, activeWorkspaceId: string): Promise<{ success: boolean; result?: any; error?: string }> {
    void action;
    void activeWorkspaceId;
    return { success: false, error: 'Intelligence action persistence and execution are not supported by a verified backend contract.' };
  },
};
