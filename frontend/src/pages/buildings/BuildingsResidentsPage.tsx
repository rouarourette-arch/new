import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Home, Mail, Phone, Search } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';

export const BuildingsResidentsPage: React.FC = () => {
  const { units, members, activeWorkspace, currentUser } = useData();
  const [searchTerm, setSearchTerm] = useState('');
  const canManageResidents = activeWorkspace?.permissions?.includes('workspace:edit') === true;
  const workspaceRole = activeWorkspace?.role?.toUpperCase();
  const isProvider = workspaceRole === 'PROVIDER';
  const isResident = workspaceRole === 'RESIDENT';

  const residents = useMemo(() => units.flatMap((unit) => {
    if (unit.status !== 'OCCUPIED' || !unit.residentUserId) return [];
    if (isResident && unit.residentUserId !== currentUser?.id) return [];
    const member = members.find(
      (candidate) => candidate.userId === unit.residentUserId &&
        candidate.status === 'ACTIVE' &&
        candidate.role.toUpperCase() !== 'PROVIDER',
    );
    if (!member) return [];

    return [{
      unitId: unit.id,
      unitNumber: unit.unitNumber,
      residentName: unit.residentName ?? member.name ?? null,
      ownerName: unit.ownerName ?? null,
      role: member.role,
      email: member.email ?? null,
      phone: member.phone || null,
      dues: unit.currentMonthlyDues ?? null,
      monthlyRent: unit.monthlyRent ?? null,
      floor: unit.floor,
      type: unit.type,
    }];
  }), [isResident, currentUser?.id, members, units]);

  const filtered = residents.filter((resident) => {
    const query = searchTerm.toLowerCase();
    return (resident.residentName ?? '').toLowerCase().includes(query) ||
      resident.unitNumber.toLowerCase().includes(query) ||
      (!isResident && (resident.email ?? '').toLowerCase().includes(query));
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Residents, Owners & Occupancy Directory
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Current apartment residents in {activeWorkspace?.name}
          </p>
        </div>
        {canManageResidents && (
          <Link to="/app/buildings/units" className="text-sm font-semibold text-[#234B3A] dark:text-[#8FAF9A]">
            Manage apartments and occupancy
          </Link>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search by resident name, apartment number, or email..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      {filtered.length ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {filtered.map((resident) => (
            <Card key={resident.unitId} className="flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-base font-bold text-[#202B25] dark:text-[#F1F4F0]">
                      {resident.residentName}
                    </h3>
                    <div className="flex items-center gap-2 text-xs text-[#234B3A] dark:text-[#8FAF9A] font-semibold mt-0.5">
                      <Home className="w-3.5 h-3.5" />
                      <span>Apartment {resident.unitNumber} (Floor {resident.floor ?? 'Unavailable'})</span>
                      <Badge variant="neutral" size="sm">{resident.role}</Badge>
                    </div>
                  </div>
                  <Badge variant="success" size="sm" dot>Active Resident</Badge>
                </div>

                <div className="p-3 rounded-xl bg-[#F3F5F2] dark:bg-[#1D2A23] border border-[#E3EAE4] dark:border-[#354A3D] space-y-1.5 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  {!isProvider && <div className="flex items-center justify-between">
                    <span>Deed Owner:</span>
                    <span className="font-semibold text-[#202B25] dark:text-[#F1F4F0]">{resident.ownerName ?? 'Unavailable'}</span>
                  </div>}
                  {!isProvider && !isResident && <div className="flex items-center justify-between">
                    <span>Monthly Rent:</span>
                    <span className="font-mono font-medium text-[#202B25] dark:text-[#F1F4F0]">
                      {resident.monthlyRent == null ? 'Not defined' : `TND ${resident.monthlyRent.toFixed(2)}/mo`}
                    </span>
                  </div>}
                  {!isProvider && !isResident && <div className="flex items-center justify-between">
                    <span>Monthly Building Dues:</span>
                    <span className="font-mono font-medium text-[#202B25] dark:text-[#F1F4F0]">
                      {resident.dues == null ? 'Unavailable' : `TND ${resident.dues.toFixed(2)}/mo`}
                    </span>
                  </div>}
                </div>

                {!isResident && <div className="space-y-1 text-xs text-[#78847C] dark:text-[#B1BDB4]">
                  <div className="flex items-center gap-2"><Mail className="w-3.5 h-3.5" /><span>{resident.email || 'Unavailable'}</span></div>
                  <div className="flex items-center gap-2"><Phone className="w-3.5 h-3.5" /><span>{resident.phone || 'Unavailable'}</span></div>
                </div>}
              </div>

              <div className="pt-3 border-t border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between text-xs text-[#78847C] dark:text-[#B1BDB4]">
                <span className="flex items-center gap-1 font-mono"><FileText className="w-3.5 h-3.5" />Apartment #{resident.unitNumber}</span>
                <span>{resident.type}</span>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="text-center text-sm text-[#78847C] dark:text-[#B1BDB4]">
          {residents.length ? 'No residents match your search.' : 'No members currently have an active apartment residency.'}
        </Card>
      )}
    </div>
  );
};
