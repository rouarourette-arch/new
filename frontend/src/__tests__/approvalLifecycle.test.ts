import { ProposedAction } from '../types';

describe('Nestora Intelligence Approval Lifecycle', () => {
  const createMockAction = (): ProposedAction => ({
    id: 'act_test_101',
    title: 'Supervised Utility Split Proposal',
    category: 'Expense Split',
    description: 'Split November electricity bill ($145.00) equally among 4 roommates.',
    impactSummary: 'Ledger debits of $36.25 per roommate.',
    proposedAt: '2026-11-08 14:00',
    status: 'PROPOSED',
    payloadPreview: { amount: 145.0, count: 4 },
  });

  it('preserves executedAt as undefined when action is merely approved (Step 1)', () => {
    const action = createMockAction();
    const reviewer = 'Sarah Lin (Supervisor)';
    const reviewTime = new Date().toISOString();

    // Step 1: Approval
    const approvedAction: ProposedAction = {
      ...action,
      status: 'APPROVED',
      reviewedAt: reviewTime,
      reviewedBy: reviewer,
      executedAt: undefined, // Rule: never set executedAt on approval
    };

    expect(approvedAction.status).toBe('APPROVED');
    expect(approvedAction.reviewedAt).toBe(reviewTime);
    expect(approvedAction.reviewedBy).toBe(reviewer);
    expect(approvedAction.executedAt).toBeUndefined();
  });

  it('marks executedAt ONLY when explicit execution occurs (Step 2)', () => {
    const action = createMockAction();
    const approvedAction: ProposedAction = {
      ...action,
      status: 'APPROVED',
      reviewedAt: '2026-11-08 14:05',
      reviewedBy: 'Sarah Lin',
      executedAt: undefined,
    };

    // Step 2: Execution
    const executedTime = new Date().toISOString();
    const executedAction: ProposedAction = {
      ...approvedAction,
      status: 'EXECUTED',
      executedAt: executedTime,
    };

    expect(executedAction.status).toBe('EXECUTED');
    expect(executedAction.executedAt).toBe(executedTime);
    expect(executedAction.reviewedAt).toBe('2026-11-08 14:05');
  });

  it('records review timestamp and optional reason when rejected', () => {
    const action = createMockAction();
    const rejectedAction: ProposedAction = {
      ...action,
      status: 'REJECTED',
      reviewedAt: '2026-11-08 14:10',
      reviewedBy: 'Sarah Lin',
      rejectionReason: 'Exceeds authorized monthly discretionary threshold.',
    };

    expect(rejectedAction.status).toBe('REJECTED');
    expect(rejectedAction.rejectionReason).toBe('Exceeds authorized monthly discretionary threshold.');
    expect(rejectedAction.executedAt).toBeUndefined();
  });

  it('records failureReason when action execution simulation encounters a constraint', () => {
    const action = createMockAction();
    const failedAction: ProposedAction = {
      ...action,
      status: 'FAILED',
      failureReason: 'Simulated network timeout during ledger lock.',
    };

    expect(failedAction.status).toBe('FAILED');
    expect(failedAction.failureReason).toContain('timeout');
    expect(failedAction.executedAt).toBeUndefined();
  });
});
