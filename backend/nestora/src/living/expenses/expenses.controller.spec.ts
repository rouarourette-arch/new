import { ExpensesController } from './expenses.controller.js';

describe('ExpensesController update authorization forwarding', () => {
  it.each([
    ['OWNER with edit_all', ['expenses:edit_own', 'expenses:edit_all'], true],
    ['ROOMMATE with edit_own only', ['expenses:edit_own'], false],
  ])('passes the correct edit scope for %s', async (_role, workspacePermissions, canEditAll) => {
    const expensesService = { update: vi.fn().mockResolvedValue({ id: 'expense-1' }) };
    const controller = new ExpensesController(expensesService as any);

    await controller.update(
      'household-1',
      'expense-1',
      { id: 'user-1', isPlatformAdmin: false },
      { workspacePermissions },
      {},
    );

    expect(expensesService.update).toHaveBeenCalledWith(
      'household-1',
      'expense-1',
      'user-1',
      {},
      canEditAll,
    );
  });
});

describe('ExpensesController delete authorization', () => {
  it('forwards delete only for an OWNER workspace role', async () => {
    const expensesService = { delete: vi.fn().mockResolvedValue({ message: 'deleted' }) };
    const controller = new ExpensesController(expensesService as any);
    await controller.delete('household-1', 'expense-1', { id: 'owner-1', isPlatformAdmin: false }, { workspaceRole: 'OWNER' });
    expect(expensesService.delete).toHaveBeenCalledWith('household-1', 'expense-1', 'owner-1');
  });

  it.each(['ROOMMATE', 'PROVIDER', 'PLATFORM_ADMIN'])('rejects %s before calling the service', async (workspaceRole) => {
    const expensesService = { delete: vi.fn() };
    const controller = new ExpensesController(expensesService as any);
    await expect(controller.delete(
      'household-1',
      'expense-1',
      { id: 'user-1', isPlatformAdmin: workspaceRole === 'PLATFORM_ADMIN' },
      { workspaceRole },
    )).rejects.toThrow('Only the household owner can delete expenses');
    expect(expensesService.delete).not.toHaveBeenCalled();
  });
});
