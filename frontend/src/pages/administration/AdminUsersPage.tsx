import React, { useState } from 'react';
import {
  UserCircle,
  Search,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { useData } from '../../contexts/DataContext';

export const AdminUsersPage: React.FC = () => {
  const { platformUsers } = useData();
  const [searchTerm, setSearchTerm] = useState('');

  const filtered = platformUsers.filter((u) => {
    return (
      u.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (u.role ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202B25] dark:text-[#F1F4F0]">
            Global User Directory & IAM Console
          </h1>
          <p className="text-sm text-[#78847C] dark:text-[#B1BDB4] mt-0.5">
            Identity and access governance across all multi-tenant workspaces
          </p>
        </div>
      </div>

      <p role="status" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">MFA status and last login are not included in the verified platform user response. User creation is unavailable.</p>

      <div className="flex items-center gap-3">
        <div className="flex-1">
          <Input
            placeholder="Search users by name, email, or role..."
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
                <th className="py-3 px-4">User Identity</th>
                <th className="py-3 px-4">Global IAM Role</th>
                <th className="py-3 px-4">Associated Tenants</th>
                <th className="py-3 px-4">MFA Status</th>
                <th className="py-3 px-4">Last Activity</th>
                <th className="py-3 px-4 text-right">Account Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3EAE4] dark:divide-[#354A3D]">
              {filtered.map((user) => (
                <tr key={user.id} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                  <td className="py-3.5 px-4">
                    <p className="font-bold text-sm text-[#202B25] dark:text-[#F1F4F0]">
                      {user.name}
                    </p>
                    <p className="text-xs text-[#78847C] dark:text-[#B1BDB4]">
                      {user.email}
                    </p>
                  </td>
                  <td className="py-3.5 px-4">
                    <Badge variant="primary" size="sm">
                      {user.isPlatformAdmin ? 'Platform Administrator' : 'Workspace roles vary'}
                    </Badge>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium text-[#202B25] dark:text-[#F1F4F0]">
                    {user.tenantsCount == null ? 'Unavailable' : `${user.tenantsCount} Workspace${user.tenantsCount !== 1 ? 's' : ''}`}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="text-xs text-[#78847C]">Unavailable</span>
                  </td>
                  <td className="py-3.5 px-4 font-mono text-xs text-[#78847C] dark:text-[#B1BDB4]">
                    {user.lastLogin ?? 'Unavailable'}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <Badge variant={user.status === 'ACTIVE' ? 'success' : user.status ? 'warning' : 'neutral'} size="sm" dot>
                      {user.status ?? 'Unavailable'}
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

