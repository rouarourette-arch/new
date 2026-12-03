import type { WorkspaceType } from '../types';

export interface WorkspaceCreationFields {
  type: WorkspaceType;
  name: string;
  description: string;
  address: string;
  city: string;
  floors: string;
}

export function validateWorkspaceCreation(fields: WorkspaceCreationFields): string | null {
  if (fields.name.trim().length < 2 || fields.name.trim().length > 100) {
    return 'Workspace name must be between 2 and 100 characters.';
  }
  if (fields.description.trim().length > 500) {
    return 'Description must be 500 characters or fewer.';
  }
  if (fields.type !== 'BUILDING') return null;
  if (!fields.address.trim() || fields.address.trim().length > 255) {
    return 'Enter a building address (255 characters or fewer).';
  }
  if (!fields.city.trim() || fields.city.trim().length > 100) {
    return 'Enter a city (100 characters or fewer).';
  }
  const floorCount = Number(fields.floors);
  if (!Number.isInteger(floorCount) || floorCount < 1) {
    return 'Enter a whole number of floors, at least 1.';
  }
  return null;
}

export async function runWorkspaceCreationOnce<T>(
  pending: { current: boolean },
  operation: () => Promise<T>,
): Promise<{ started: boolean; value?: T }> {
  if (pending.current) return { started: false };
  pending.current = true;
  try {
    return { started: true, value: await operation() };
  } finally {
    pending.current = false;
  }
}
