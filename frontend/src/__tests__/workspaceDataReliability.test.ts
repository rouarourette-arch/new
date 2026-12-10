import { describe, expect, it } from 'vitest';
import type { Workspace } from '../types';
import { RequestSequence } from '../services/requestSequence';
import { getWorkspaceResourceKind, loadScopedResource, resolveWorkspaceSelection, type WorkspaceResourceState } from '../services/workspaceDataLoading';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const workspace = (id: string, type: 'LIVING' | 'BUILDING'): Workspace => ({
  id, name: id, type, role: type === 'BUILDING' ? 'RESIDENT' : 'ROOMMATE',
});

describe('workspace data request reliability', () => {
  it('does not load workspace collections for either Building or Living Providers', () => {
    expect(getWorkspaceResourceKind({ type: 'BUILDING', role: 'PROVIDER' })).toBe('NONE');
    expect(getWorkspaceResourceKind({ type: 'LIVING', role: 'PROVIDER' })).toBe('NONE');
    expect(getWorkspaceResourceKind({ type: 'LIVING', role: 'ROOMMATE' })).toBe('LIVING');
    expect(getWorkspaceResourceKind({ type: 'BUILDING', role: 'RESIDENT' })).toBe('BUILDING');
  });

  it('1. ignores an earlier workspace refresh that resolves last', async () => {
    const sequence = new RequestSequence();
    const older = deferred<string[]>();
    const newer = deferred<string[]>();
    let committed: string[] = [];
    const refresh = async (request: Promise<string[]>) => {
      const ticket = sequence.next();
      const result = await request;
      if (sequence.isCurrent(ticket)) committed = result;
    };
    const first = refresh(older.promise);
    const second = refresh(newer.promise);
    newer.resolve(['new']);
    await second;
    older.resolve(['old']);
    await first;
    expect(committed).toEqual(['new']);
  });

  it('2. preserves the latest workspace switch when responses resolve in reverse order', async () => {
    const sequence = new RequestSequence();
    const living = deferred<string>();
    const building = deferred<string>();
    let active = '';
    const select = async (workspaceId: string, request: Promise<string>) => {
      const ticket = sequence.next();
      await request;
      if (sequence.isCurrent(ticket)) active = workspaceId;
    };
    const first = select('living', living.promise);
    const second = select('building', building.promise);
    building.resolve('ok');
    await second;
    living.resolve('ok');
    await first;
    expect(active).toBe('building');
  });

  it('3. ignores a resource response associated with the previous workspace', async () => {
    const scope = new RequestSequence();
    const oldLoad = deferred<string[]>();
    const newLoad = deferred<string[]>();
    let data: string[] = [];
    const load = async (workspaceId: string, workspaceType: 'LIVING' | 'BUILDING', request: Promise<string[]>) => {
      const ticket = scope.next();
      await loadScopedResource({
        name: 'records',
        workspaceId,
        workspaceType,
        load: () => request,
        isCurrent: () => scope.isCurrent(ticket),
        onData: (result) => { data = result; },
        onState: () => {},
        onError: () => {},
      });
    };
    const first = load('living-1', 'LIVING', oldLoad.promise);
    const second = load('building-1', 'BUILDING', newLoad.promise);
    newLoad.resolve(['new workspace record']);
    await second;
    oldLoad.resolve(['old workspace record']);
    await first;
    expect(data).toEqual(['new workspace record']);
  });

  it('4. ignores a pending workspace refresh after logout invalidates its session', async () => {
    const session = new RequestSequence();
    const request = deferred<string[]>();
    const ticket = session.next();
    let committed: string[] = [];
    session.invalidate();
    request.resolve(['private workspace']);
    const result = await request.promise;
    if (session.isCurrent(ticket)) committed = result;
    expect(committed).toEqual([]);
  });

  it('5. ignores a pending workspace switch after logout invalidates its request', async () => {
    const switches = new RequestSequence();
    const request = deferred<string>();
    const ticket = switches.next();
    let activeId = '';
    switches.invalidate();
    request.resolve('workspace-old');
    const id = await request.promise;
    if (switches.isCurrent(ticket)) activeId = id;
    expect(activeId).toBe('');
  });

  it('6. ignores workspace resources after session expiration', async () => {
    const session = new RequestSequence();
    const load = deferred<string[]>();
    const ticket = session.next();
    let privateRecords: string[] = [];
    session.invalidate();
    load.resolve(['private']);
    const value = await load.promise;
    if (session.isCurrent(ticket)) privateRecords = value;
    expect(privateRecords).toEqual([]);
  });

  it('7. scopes data when switching from Living to Buildings', async () => {
    const scope = new RequestSequence();
    const state: WorkspaceResourceState[] = [];
    const oldTicket = scope.next();
    const buildingTicket = scope.next();
    await loadScopedResource({
      name: 'units', workspaceId: 'building-1', workspaceType: 'BUILDING', load: async () => [],
      isCurrent: () => scope.isCurrent(buildingTicket), onData: () => {}, onState: (value) => state.push(value), onError: () => {},
    });
    expect(state.every((entry) => entry.workspaceId === 'building-1' && entry.workspaceType === 'BUILDING')).toBe(true);
    expect(scope.isCurrent(oldTicket)).toBe(false);
  });

  it('8. scopes data when switching from Buildings to Living', async () => {
    const state: WorkspaceResourceState[] = [];
    await loadScopedResource({
      name: 'tasks', workspaceId: 'living-1', workspaceType: 'LIVING', load: async () => [],
      isCurrent: () => true, onData: () => {}, onState: (value) => state.push(value), onError: () => {},
    });
    expect(state.at(-1)).toMatchObject({ workspaceId: 'living-1', workspaceType: 'LIVING', status: 'empty' });
  });

  it('9. marks a failed request as an error rather than an empty result', async () => {
    const state: WorkspaceResourceState[] = [];
    await loadScopedResource({
      name: 'expenses', workspaceId: 'living-1', workspaceType: 'LIVING', load: async () => { throw new Error('offline'); },
      isCurrent: () => true, onData: () => {}, onState: (value) => state.push(value), onError: () => {},
    });
    expect(state.map((value) => value.status)).toEqual(['loading', 'error']);
  });

  it('10. keeps a genuine empty response distinct from a request failure', async () => {
    const state: WorkspaceResourceState[] = [];
    await loadScopedResource({
      name: 'expenses', workspaceId: 'living-1', workspaceType: 'LIVING', load: async () => [],
      isCurrent: () => true, onData: () => {}, onState: (value) => state.push(value), onError: () => {},
    });
    expect(state.map((value) => value.status)).toEqual(['loading', 'empty']);
  });

  it('11. allows unrelated resources to succeed when one request fails', async () => {
    const states: Record<string, string> = {};
    const run = (name: string, load: () => Promise<string[]>) => loadScopedResource({
      name, workspaceId: 'living-1', workspaceType: 'LIVING', load, isCurrent: () => true,
      onData: () => {}, onState: (value) => { states[name] = value.status; }, onError: () => {},
    });
    await Promise.all([run('expenses', async () => { throw new Error('offline'); }), run('tasks', async () => ['real task'])]);
    expect(states).toEqual({ expenses: 'error', tasks: 'success' });
  });

  it('12. discards a stored workspace ID absent from the latest API list', () => {
    expect(resolveWorkspaceSelection([workspace('w2', 'LIVING')], 'removed', '').invalidPreferredId).toBe(true);
  });

  it('13. clears selection when a previously selected workspace is no longer accessible', () => {
    expect(resolveWorkspaceSelection([workspace('w2', 'BUILDING')], '', 'revoked')).toEqual({ workspaceId: null, invalidPreferredId: true });
  });

  it('14. invalidates an earlier user session before another account can commit data', () => {
    const session = new RequestSequence();
    const oldUserTicket = session.next();
    session.next();
    expect(session.isCurrent(oldUserTicket)).toBe(false);
  });

  it('15. keeps platform-admin request sequencing separate from workspace resource sequencing', () => {
    const admin = new RequestSequence();
    const workspace = new RequestSequence();
    const adminTicket = admin.next();
    workspace.next();
    expect(admin.isCurrent(adminTicket)).toBe(true);
  });
});
