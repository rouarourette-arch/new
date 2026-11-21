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
    if (action.status !== 'APPROVED') {
      return { success: false, error: 'Only APPROVED actions can be executed.' };
    }

    try {
      const payload = action.payloadPreview || {};

      switch (action.category) {
        case 'Expense Split': {
          if (!payload.amount || !payload.title) {
            throw new Error('Expense action payload missing required title or amount.');
          }
          const exp = await livingService.createExpense(activeWorkspaceId, {
            title: payload.title,
            amount: Number(payload.amount),
            category: payload.category || 'HOUSEHOLD',
            splitMethod: payload.splitMethod || 'EQUAL',
            participants: payload.participants || [],
            description: payload.description,
          });
          return { success: true, result: exp };
        }

        case 'Chore Reassignment': {
          if (!payload.title) {
            throw new Error('Chore action payload missing required title.');
          }
          const task = await livingService.createTask(activeWorkspaceId, {
            title: payload.title,
            priority: payload.priority || 'MEDIUM',
            description: payload.description,
            dueDate: payload.dueDate,
            assigneeIds: payload.assigneeIds || [],
          });
          return { success: true, result: task };
        }

        case 'Meeting Notice': {
          if (!payload.title || !payload.content) {
            throw new Error('Meeting notice payload missing title or content.');
          }
          const anc = await buildingsService.addAnnouncement(activeWorkspaceId, {
            title: payload.title,
            content: payload.content,
          });
          return { success: true, result: anc };
        }

        case 'Maintenance Escalation': {
          if (!payload.title || !payload.description) {
            throw new Error('Maintenance escalation payload missing title or description.');
          }
          const tkt = await buildingsService.createTicket(activeWorkspaceId, {
            title: payload.title,
            description: payload.description,
            priority: payload.priority || 'HIGH',
            category: payload.category || 'GENERAL',
          });
          return { success: true, result: tkt };
        }

        default:
          throw new Error(`No backend operation mapped for AI action category "${action.category}".`);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Execution failed';
      return { success: false, error: message };
    }
  },
};
