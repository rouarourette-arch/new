import React, { useState } from 'react';
import { Server, Search } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';

export const AdminTenantsPage: React.FC = () => {
  const { tenants } = useData();
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = tenants.filter((t) => {
    return (
      t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.subdomain ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.ownerEmail ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Platform Tenant Fleet Management
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Provision, inspect, and govern multi-tenant building and co-living client workspaces
          </p>
        </div>
      </div>

      <p role="status" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">Tenant provisioning is unavailable in the verified backend contract.</p>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search by tenant workspace name, subdomain, or owner email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
      </div>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F3F5F2]/70 dark:bg-[#1D2A23] text-xs font-semibold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] border-b border-[#E3EAE4] dark:border-[#354A3D]">
              <tr>
                <th className="py-3 px-4">Workspace Tenant</th>
                <th className="py-3 px-4">Subdomain Endpoint</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Primary Custodian</th>
                <th className="py-3 px-4">Active Capacity</th>
                <th className="py-3 px-4">Health Index</th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {filtered.map((tenant) => (
                <tr key={tenant.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                      {tenant.name}
                    </p>
                    <p className="text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
                      {tenant.createdDate ?? 'Creation date unavailable'}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#234B3A] dark:text-[#8FAF9A]">
                    {tenant.subdomain ?? 'Unavailable'}
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge variant={tenant.type === 'BUILDING' ? 'primary' : 'success'} size="sm">
                      {tenant.type === 'BUILDING' ? 'Condominium' : 'Co-Living'}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#202B25] dark:text-[#F1F4F0]">
                    {tenant.ownerEmail ?? 'Unavailable'}
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    {tenant.activeUnitsOrRooms == null ? 'Unavailable' : `${tenant.activeUnitsOrRooms} members`}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2">
                      <div className="w-16 h-2 rounded-full bg-[#EAECE8] dark:bg-[#1D2A23] overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 rounded-full"
                          style={{ width: `${tenant.healthScore ?? 0}%` }}
                        />
                      </div>
                      <span className="font-mono text-xs font-bold text-[#202B25] dark:text-[#F1F4F0]">
                        {tenant.healthScore == null ? 'Unavailable' : `${tenant.healthScore}%`}
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <Badge
                      variant={tenant.status === 'HEALTHY' ? 'success' : tenant.status ? 'warning' : 'neutral'}
                      size="sm"
                      dot
                    >
                      {tenant.status ?? 'Unavailable'}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

    </div>
  );
};
