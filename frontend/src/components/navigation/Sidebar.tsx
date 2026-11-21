import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Home,
  Building2,
  Users,
  Receipt,
  Scale,
  CheckSquare,
  ShoppingCart,
  CalendarDays,
  PieChart,
  Wrench,
  KeyRound,
  ShieldAlert,
  Sparkles,
  CheckCircle2,
  FolderLock,
  Megaphone,
  Vote,
  FileSpreadsheet,
  Activity,
  Server,
  Layers,
  Bell,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  UserCheck,
  Building,
  UserCircle,
  Lock,
  Briefcase,
  MessageSquare,
  MessageCircle,
} from 'lucide-react';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { useData } from '../../contexts/DataContext';
import { UserRole } from '../../types';

interface SidebarProps {
  onCloseMobile?: () => void;
}

/** Roles that can access full building management features */
const BUILDING_MANAGEMENT_ROLES: UserRole[] = ['WORKSPACE_OWNER', 'WORKSPACE_MANAGER'];
/** Roles that can access financial reports */
const FINANCIAL_REPORT_ROLES: UserRole[] = ['WORKSPACE_OWNER', 'WORKSPACE_MANAGER'];
/** Roles that can manage members */
const MEMBER_MANAGEMENT_ROLES: UserRole[] = ['WORKSPACE_OWNER', 'WORKSPACE_MANAGER'];
/** Roles that can manage living households fully */
const LIVING_MANAGEMENT_ROLES: UserRole[] = ['WORKSPACE_OWNER', 'WORKSPACE_MANAGER'];
/** Roles that can see global audit logs: Platform Super Admin only */
const AUDIT_ROLES: UserRole[] = ['PLATFORM_ADMIN'];

export const Sidebar: React.FC<SidebarProps> = ({ onCloseMobile }) => {
  const { activeWorkspace, proposedActions, notifications, currentUser } = useData();
  const location = useLocation();

  const role = (activeWorkspace?.role || currentUser.role) as UserRole;
  const isPlatformAdmin = role === 'PLATFORM_ADMIN';
  const isOwner = role === 'WORKSPACE_OWNER';
  const isManager = role === 'WORKSPACE_MANAGER';
  const isResident = role === 'RESIDENT';
  const isRoommate = role === 'ROOMMATE';
  const isProvider = role === 'PROVIDER';

  const canManageBuilding = isPlatformAdmin || isOwner || isManager;
  const canSeeFinancialReports = isPlatformAdmin || isOwner || isManager;
  const canManageMembers = isPlatformAdmin || isOwner || isManager;
  const canSeeAuditLogs = AUDIT_ROLES.includes(role);

  // Collapsible sections
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    living: true,
    buildings: true,
    intelligence: true,
    admin: isPlatformAdmin, // auto-open only for platform admins
    core: true,
  });

  const toggleSection = (sec: string) => {
    setOpenSections((prev) => ({ ...prev, [sec]: !prev[sec] }));
  };

  const pendingApprovalsCount = proposedActions.filter((a) => a.status === 'PROPOSED').length;
  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
      isActive
        ? 'bg-[#234B3A] text-white font-semibold shadow-sm dark:bg-[#8FAF9A] dark:text-[#18231E]'
        : 'text-[#78847C] dark:text-[#B1BDB4] hover:bg-black/5 dark:hover:bg-white/5 hover:text-[#202B25] dark:hover:text-[#F1F4F0]'
    }`;

  return (
    <aside className="w-64 h-full flex flex-col bg-white dark:bg-[#1D2A23] border-r border-[#E3EAE4] dark:border-[#354A3D] select-none">
      {/* Brand Header */}
      <div className="p-4 border-b border-[#E3EAE4] dark:border-[#354A3D] flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#234B3A] dark:bg-[#8FAF9A] flex items-center justify-center text-white dark:text-[#18231E] font-extrabold text-base shadow-sm">
            N
          </div>
          <div>
            <h1 className="font-extrabold text-base tracking-tight text-[#202B25] dark:text-[#F1F4F0] leading-none">
              NESTORA
            </h1>
            <p className="text-[10px] text-[#78847C] dark:text-[#B1BDB4] tracking-wider uppercase font-medium mt-0.5">
              Shared Living Platform
            </p>
          </div>
        </div>
      </div>

      {/* Workspace Switcher */}
      <div className="p-3 border-b border-[#E3EAE4] dark:border-[#354A3D]">
        <WorkspaceSwitcher />
      </div>

      {/* Navigation Links Scrollable Area */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">

        {/* ── PROVIDER: minimal nav — only their interventions ── */}
        {isProvider && activeWorkspace.type === 'BUILDING' && (
          <div>
            <div className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
              <span>Service Provider</span>
            </div>
            <div className="mt-1.5 space-y-0.5" onClick={onCloseMobile}>
              <NavLink to="/buildings/maintenance" className={navLinkClass}>
                <Wrench className="w-4 h-4 shrink-0" />
                <span>My Interventions</span>
              </NavLink>
            </div>
          </div>
        )}

        {/* ── NESTORA LIVING SECTION ── */}
        {activeWorkspace.type === 'LIVING' && !isProvider && (
          <div>
            <button
              onClick={() => toggleSection('living')}
              className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25] dark:hover:text-[#F1F4F0] transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <Home className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                <span>Nestora Living</span>
              </div>
              {openSections.living ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {openSections.living && (
              <div className="mt-1.5 space-y-0.5" onClick={onCloseMobile}>
                <NavLink to="/living" end className={navLinkClass}>
                  <Home className="w-4 h-4 shrink-0" />
                  <span>Household Dashboard</span>
                </NavLink>

                {/* Members management — owner/manager only */}
                {canManageMembers && (
                  <NavLink to="/living/members" className={navLinkClass}>
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Roommates & Roster</span>
                  </NavLink>
                )}

                <NavLink to="/living/expenses" className={navLinkClass}>
                  <Receipt className="w-4 h-4 shrink-0" />
                  <span>Expenses & Splits</span>
                </NavLink>

                <NavLink to="/living/debts" className={navLinkClass}>
                  <Scale className="w-4 h-4 shrink-0" />
                  <span>Debts & Settlements</span>
                </NavLink>

                <NavLink to="/living/tasks" className={navLinkClass}>
                  <CheckSquare className="w-4 h-4 shrink-0" />
                  <span>Tasks & Chores</span>
                </NavLink>

                <NavLink to="/living/shopping" className={navLinkClass}>
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  <span>Shopping & Pantry</span>
                </NavLink>

                <NavLink to="/living/bills" className={navLinkClass}>
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span>Bills & Reminders</span>
                </NavLink>

                {/* Budget — owner/manager only */}
                {(isOwner || isManager) && (
                  <NavLink to="/living/budgets" className={navLinkClass}>
                    <PieChart className="w-4 h-4 shrink-0" />
                    <span>Household Budgets</span>
                  </NavLink>
                )}

                <NavLink to="/living/maintenance" className={navLinkClass}>
                  <Wrench className="w-4 h-4 shrink-0" />
                  <span>Landlord Dispatch</span>
                </NavLink>

                <NavLink to="/living/amenities" className={navLinkClass}>
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>Shared Facilities</span>
                </NavLink>

                <NavLink to="/living/discussions" className={navLinkClass}>
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>Discussions & Forum</span>
                </NavLink>

                <NavLink to="/living/chat" className={navLinkClass}>
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Household Chat</span>
                </NavLink>

                <NavLink to="/living/calendar" className={navLinkClass}>
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span>Household Calendar</span>
                </NavLink>

                <NavLink to="/living/reminders" className={navLinkClass}>
                  <Bell className="w-4 h-4 shrink-0" />
                  <span>Reminders</span>
                </NavLink>

                {/* Onboarding & rules — owner/manager only */}
                {(isOwner || isManager) && (
                  <>
                    <NavLink to="/living/guests" className={navLinkClass}>
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span>Roommate Onboarding</span>
                    </NavLink>
                    <NavLink to="/living/rules" className={navLinkClass}>
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>House Rules</span>
                    </NavLink>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── NESTORA BUILDINGS SECTION ── */}
        {activeWorkspace.type === 'BUILDING' && !isProvider && (
          <div>
            <button
              onClick={() => toggleSection('buildings')}
              className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25] dark:hover:text-[#F1F4F0] transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                <span>Nestora Buildings</span>
              </div>
              {openSections.buildings ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {openSections.buildings && (
              <div className="mt-1.5 space-y-0.5" onClick={onCloseMobile}>
                <NavLink to="/buildings" end className={navLinkClass}>
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>Buildings Dashboard</span>
                </NavLink>

                {/* Units — management only */}
                {canManageBuilding && (
                  <NavLink to="/buildings/units" className={navLinkClass}>
                    <Building className="w-4 h-4 shrink-0" />
                    <span>Units & Apartments</span>
                  </NavLink>
                )}

                {/* Residents — management only */}
                {canManageMembers && (
                  <NavLink to="/buildings/residents" className={navLinkClass}>
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>Residents & Owners</span>
                  </NavLink>
                )}

                {/* Expenses & Contributions visible to all building members */}
                <NavLink to="/buildings/contributions" className={navLinkClass}>
                  <Receipt className="w-4 h-4 shrink-0" />
                  <span>Expenses & Contributions</span>
                </NavLink>

                {/* Maintenance visible to all building members */}
                <NavLink to="/buildings/maintenance" className={navLinkClass}>
                  <Wrench className="w-4 h-4 shrink-0" />
                  <span>Maintenance Dispatch</span>
                </NavLink>

                {/* Service Providers — management only */}
                {canManageBuilding && (
                  <NavLink to="/buildings/providers" className={navLinkClass}>
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Service Providers</span>
                  </NavLink>
                )}

                {/* Calendar — all building members */}
                <NavLink to="/buildings/calendar" className={navLinkClass}>
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span>Master Calendar</span>
                </NavLink>

                {/* Documents — all building members */}
                <NavLink to="/buildings/documents" className={navLinkClass}>
                  <FolderLock className="w-4 h-4 shrink-0" />
                  <span>Documents & Legal</span>
                </NavLink>

                {/* Announcements — all building members */}
                <NavLink to="/buildings/announcements" className={navLinkClass}>
                  <Megaphone className="w-4 h-4 shrink-0" />
                  <span>Announcements</span>
                </NavLink>

                {/* Assembly & Voting — all building members */}
                <NavLink to="/buildings/meetings" className={navLinkClass}>
                  <Vote className="w-4 h-4 shrink-0" />
                  <span>Assembly & Voting</span>
                </NavLink>

                {/* Financial Reports — owner/manager only */}
                {canSeeFinancialReports && (
                  <NavLink to="/buildings/reports" className={navLinkClass}>
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                    <span>Financial Reports</span>
                  </NavLink>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── NESTORA INTELLIGENCE SECTION — hidden from PROVIDER ── */}
        {!isProvider && (
          <div>
            <button
              onClick={() => toggleSection('intelligence')}
              className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25] dark:hover:text-[#F1F4F0] transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#D9A66F]" />
                <span>Nestora Intelligence</span>
              </div>
              {openSections.intelligence ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {openSections.intelligence && (
              <div className="mt-1.5 space-y-0.5" onClick={onCloseMobile}>
                <NavLink to="/intelligence" end className={navLinkClass}>
                  <Sparkles className="w-4 h-4 shrink-0 text-[#D9A66F]" />
                  <span>Copilot Command Center</span>
                </NavLink>
                {/* Action approvals — owner/manager/admin only */}
                {(isOwner || isManager || isPlatformAdmin) && (
                  <NavLink to="/intelligence/actions" className={navLinkClass}>
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="flex-1">2-Step Action Approvals</span>
                    {pendingApprovalsCount > 0 && (
                      <span className="text-[10px] font-bold bg-[#D9A66F] text-[#202B25] px-1.5 py-0.2 rounded-full">
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </NavLink>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── PLATFORM ADMINISTRATION — PLATFORM_ADMIN only ── */}
        {isPlatformAdmin && (
          <div>
            <button
              onClick={() => toggleSection('admin')}
              className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25] dark:hover:text-[#F1F4F0] transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <Server className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
                <span>Platform Admin</span>
              </div>
              {openSections.admin ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>

            {openSections.admin && (
              <div className="mt-1.5 space-y-0.5" onClick={onCloseMobile}>
                <NavLink to="/admin/monitoring" className={navLinkClass}>
                  <Activity className="w-4 h-4 shrink-0" />
                  <span>System Monitoring</span>
                </NavLink>
                <NavLink to="/admin/tenants" className={navLinkClass}>
                  <Server className="w-4 h-4 shrink-0" />
                  <span>Tenant Fleet</span>
                </NavLink>
                <NavLink to="/admin/users" className={navLinkClass}>
                  <UserCircle className="w-4 h-4 shrink-0" />
                  <span>Global User Directory</span>
                </NavLink>
              </div>
            )}
          </div>
        )}

        {/* ── SHARED CORE & SETTINGS ── */}
        <div>
          <button
            onClick={() => toggleSection('core')}
            className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4] hover:text-[#202B25] dark:hover:text-[#F1F4F0] transition-colors"
          >
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#234B3A] dark:text-[#8FAF9A]" />
              <span>Shared Core</span>
            </div>
            {openSections.core ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>

          {openSections.core && (
            <div className="mt-1.5 space-y-0.5" onClick={onCloseMobile}>
              <NavLink to="/workspaces" className={navLinkClass}>
                <Layers className="w-4 h-4 shrink-0" />
                <span>Workspaces Hub</span>
              </NavLink>

              {/* Members & Roles — management only */}
              {canManageMembers && (
                <NavLink to="/workspace/members" className={navLinkClass}>
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Members & Roles</span>
                </NavLink>
              )}

              <NavLink to="/notifications" className={navLinkClass}>
                <Bell className="w-4 h-4 shrink-0" />
                <span className="flex-1">Notification Center</span>
                {unreadNotificationsCount > 0 && (
                  <span className="text-[10px] font-bold bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E] px-1.5 py-0.2 rounded-full">
                    {unreadNotificationsCount}
                  </span>
                )}
              </NavLink>

              {/* Audit Logs — admin & owner only */}
              {canSeeAuditLogs && (
                <NavLink to="/audit-logs" className={navLinkClass}>
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Audit & Forensic Logs</span>
                </NavLink>
              )}

              <NavLink to="/profile" className={navLinkClass}>
                <UserCircle className="w-4 h-4 shrink-0" />
                <span>Profile & Account</span>
              </NavLink>
            </div>
          )}
        </div>
      </div>

      {/* Footer System Status Notice */}
      <div className="p-3 border-t border-[#E3EAE4] dark:border-[#354A3D] bg-[#F3F5F2]/40 dark:bg-[#18231E]/40">
        <div className="flex items-center justify-between text-[11px] text-[#78847C] dark:text-[#B1BDB4]">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium">Live Backend</span>
          </div>
          <span className="font-mono text-[10px]">v3.1-RBAC</span>
        </div>
      </div>
    </aside>
  );
};
