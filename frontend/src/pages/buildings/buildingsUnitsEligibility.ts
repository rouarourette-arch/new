import type { Unit } from '../../types';

type BuildingMember = {
  userId?: string | null;
  role: string;
  status: string;
};

export function getEligibleResidents<T extends BuildingMember>(members: T[], units: Unit[]): T[] {
  const activeResidentIds = new Set(
    units
      .filter((unit) => unit.status === 'OCCUPIED' && unit.residentUserId)
      .map((unit) => unit.residentUserId),
  );

  return members.filter(
    (member) =>
      member.status === 'ACTIVE' &&
      member.role.toUpperCase() !== 'PROVIDER' &&
      (!member.userId || !activeResidentIds.has(member.userId)),
  );
}
