
// Provide browser-like storage environment for Node test runner
const createStorageMock = () => {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => {
      store[key] = value.toString();
    },
    removeItem: (key: string) => {
      delete store[key];
    },
    clear: () => {
      store = {};
    },
    get length() {
      return Object.keys(store).length;
    },
    key: (index: number) => Object.keys(store)[index] ?? null,
  };
};

const storageMock = createStorageMock();
(globalThis as any).localStorage = storageMock;
(globalThis as any).window = globalThis;

import { storage } from '../services/storage';

describe('Centralized Demo Storage Service', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('stores and retrieves data with namespace prefix', () => {
    const testData = { id: 'ws_1', name: 'Oakwood Residence' };
    storage.set('workspace_test', testData);

    const retrieved = storage.get('workspace_test', null);
    expect(retrieved).toEqual(testData);
  });

  it('gracefully returns default value when key does not exist', () => {
    const defaultValue = [{ id: '1', name: 'Default' }];
    const retrieved = storage.get('non_existent_key', defaultValue);
    expect(retrieved).toBe(defaultValue);
  });

  it('gracefully handles corrupted JSON data without crashing', () => {
    localStorage.setItem('nestora_demo_v1_corrupted', '{invalid json: true,');
    const fallback = { fallback: true };
    const retrieved = storage.get('corrupted', fallback);
    expect(retrieved).toEqual(fallback);
  });

  it('clears all Nestora demo keys without touching external storage items', () => {
    storage.set('test_key_1', { data: 1 });
    storage.set('test_key_2', { data: 2 });
    localStorage.setItem('external_system_pref', 'keep_me');

    storage.clearAllDemoData();

    expect(storage.get('test_key_1', null)).toBeNull();
    expect(storage.get('test_key_2', null)).toBeNull();
    expect(localStorage.getItem('external_system_pref')).toBe('keep_me');
  });
});
