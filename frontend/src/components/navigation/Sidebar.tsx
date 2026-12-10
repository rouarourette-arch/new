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
  ChevronDown,
  ChevronRight,
  UserCheck,
  Building,
  UserCircle,
  Lock,
  Briefcase,
  MessageSquare,
  MessageCircle,
  Star,
  History,
} from 'lucide-react';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { useData } from '../../contexts/DataContext';
import type { ProviderNavigationAccess } from '../../hooks/useProviderNavigationAccess';
import { canShowSidebarPath, hasWorkspacePermission } from '../../services/workspaceNavigation';

interface SidebarProps {
  onCloseMobile?: () => void;
  providerNavigation: ProviderNavigationAccess;
}

export const Sidebar: React.FC<SidebarProps> = ({ onCloseMobile, providerNavigation }) => {
  const { activeWorkspace, proposedActions, notifications, currentUser } = useData();
  const location = useLocation();
  const isPlatformAdmin = currentUser?.isPlatformAdmin === true;
  const hasPermission = (permission: string) => hasWorkspacePermission(activeWorkspace, permission);
  const canManageBuilding = hasPermission('workspace:edit');
  const canSeeFinancialReports = hasPermission('reports:export')
    || (activeWorkspace?.type === 'BUILDING' && activeWorkspace?.role?.toUpperCase() === 'RESIDENT');
  const canManageMembers = hasPermission('members:view');
  const canSeeAuditLogs = hasPermission('workspace:view');
  const canSeeOwnerSharedCore = isPlatformAdmin || ['OWNER', 'WORKSPACE_OWNER'].includes(activeWorkspace?.role?.toUpperCase() ?? '');
  const isProviderAccount = activeWorkspace?.role?.toUpperCase() === 'PROVIDER' || currentUser?.role?.toUpperCase() === 'PROVIDER';

  // Collapsible sections
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    living: true,
    buildings: true,
    intelligence: true,
    admin: isPlatformAdmin, // auto-open only for platform admins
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

  const AppNavLink: React.FC<{ to: string; end?: boolean; children: React.ReactNode; className?: unknown }> = ({ to, end, children }) => {
    const allowed = canShowSidebarPath(to, { workspace: activeWorkspace, isPlatformAdmin, hasProviderContext: providerNavigation.available });
    if (!allowed) return null;
    const anchor = to.includes('#') ? to.slice(to.indexOf('#')) : null;
    return <NavLink to={to} end={end ?? Boolean(anchor)} className={({ isActive }) => navLinkClass({ isActive: isActive && (anchor ? location.hash === anchor : to === '/app/provider' ? !location.hash : true) })}>{children}</NavLink>;
  };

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
        {providerNavigation.available && isProviderAccount && (
          <nav aria-label="Provider navigation" className="space-y-4" onClick={onCloseMobile}>
            <div><p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Overview</p><div className="mt-1 space-y-0.5"><AppNavLink to="/app/provider" end className={navLinkClass}><Home className="h-4 w-4 shrink-0" /><span>Dashboard</span></AppNavLink></div></div>
            <div><p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">My Work</p><div className="mt-1 space-y-0.5">
              <AppNavLink to="/app/provider/assigned-work" end className={navLinkClass}><Wrench className="h-4 w-4 shrink-0" /><span>Assigned Work</span></AppNavLink>
              <AppNavLink to="/app/provider/history" className={navLinkClass}><History className="h-4 w-4 shrink-0" /><span>Work History</span></AppNavLink>
            </div></div>
            <div><p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">My Profile</p><div className="mt-1 space-y-0.5"><AppNavLink to="/app/provider/setup" className={navLinkClass}><UserCheck className="h-4 w-4 shrink-0" /><span>My Profile</span></AppNavLink><AppNavLink to="/app/provider/ratings" className={navLinkClass}><Star className="h-4 w-4 shrink-0" /><span>Ratings &amp; Reviews</span></AppNavLink></div></div>
            <div><p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[#78847C] dark:text-[#B1BDB4]">Communication</p><div className="mt-1 space-y-0.5"><AppNavLink to="/app/notifications" className={navLinkClass}><Bell className="h-4 w-4 shrink-0" /><span>Notifications</span>{unreadNotificationsCount > 0 && <span className="ml-auto rounded-full bg-[#E7EFE8] px-1.5 text-[10px] font-bold text-[#234B3A] dark:bg-[#354A3D] dark:text-[#B1C9B6]">{unreadNotificationsCount}</span>}</AppNavLink></div></div>
            {providerNavigation.status === 'error' && <p role="alert" className="px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">Some provider details could not be verified. <button type="button" className="font-semibold underline" onClick={providerNavigation.retry}>Retry</button></p>}
          </nav>
        )}

        {/* ── NESTORA LIVING SECTION ── */}
        {!isProviderAccount && activeWorkspace?.type === 'LIVING' && (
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
                <AppNavLink to="/app/living" end className={navLinkClass}>
                  <Home className="w-4 h-4 shrink-0" />
                  <span>Household Dashboard</span>
                </AppNavLink>

                {/* Members management — owner/manager only */}
                {canManageMembers && (
                  <AppNavLink to="/app/living/members" className={navLinkClass}>
                    <Users className="w-4 h-4 shrink-0" />
                    <span>Roommates & Roster</span>
                  </AppNavLink>
                )}

                <AppNavLink to="/app/living/expenses" className={navLinkClass}>
                  <Receipt className="w-4 h-4 shrink-0" />
                  <span>Expenses & Splits</span>
                </AppNavLink>

                <AppNavLink to="/app/living/debts" className={navLinkClass}>
                  <Scale className="w-4 h-4 shrink-0" />
                  <span>Debts & Settlements</span>
                </AppNavLink>

                <AppNavLink to="/app/living/tasks" className={navLinkClass}>
                  <CheckSquare className="w-4 h-4 shrink-0" />
                  <span>Tasks & Chores</span>
                </AppNavLink>

                <AppNavLink to="/app/living/shopping" className={navLinkClass}>
                  <ShoppingCart className="w-4 h-4 shrink-0" />
                  <span>Shopping & Pantry</span>
                </AppNavLink>

                <AppNavLink to="/app/living/bills" className={navLinkClass}>
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span>Bills & Reminders</span>
                </AppNavLink>

                {/* Budget — owner/manager only */}
                {hasPermission('expenses:view') && (
                  <AppNavLink to="/app/living/budgets" className={navLinkClass}>
                    <PieChart className="w-4 h-4 shrink-0" />
                    <span>Household Budgets</span>
                  </AppNavLink>
                )}

                <AppNavLink to="/app/living/maintenance" className={navLinkClass}>
                  <Wrench className="w-4 h-4 shrink-0" />
                  <span>Landlord Dispatch</span>
                </AppNavLink>

                <AppNavLink to="/app/living/amenities" className={navLinkClass}>
                  <Layers className="w-4 h-4 shrink-0" />
                  <span>Shared Facilities</span>
                </AppNavLink>

                <AppNavLink to="/app/living/discussions" className={navLinkClass}>
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span>Discussions & Forum</span>
                </AppNavLink>

                <AppNavLink to="/app/living/chat" className={navLinkClass}>
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Household Chat</span>
                </AppNavLink>

                <AppNavLink to="/app/living/calendar" className={navLinkClass}>
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span>Household Calendar</span>
                </AppNavLink>

                <AppNavLink to="/app/living/reminders" className={navLinkClass}>
                  <Bell className="w-4 h-4 shrink-0" />
                  <span>Reminders</span>
                </AppNavLink>

                {/* Onboarding & rules — owner/manager only */}
                {hasPermission('workspace:view') && (
                  <>
                    <AppNavLink to="/app/living/guests" className={navLinkClass}>
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span>Roommate Onboarding</span>
                    </AppNavLink>
                    <AppNavLink to="/app/living/rules" className={navLinkClass}>
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>House Rules</span>
                    </AppNavLink>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── NESTORA BUILDINGS SECTION ── */}
        {!isProviderAccount && activeWorkspace?.type === 'BUILDING' && (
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
                <AppNavLink to="/app/buildings" end className={navLinkClass}>
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>Buildings Dashboard</span>
                </AppNavLink>

                {/* The route filter uses the verified workspace:view read permission. */}
                <AppNavLink to="/app/buildings/units" className={navLinkClass}>
                  <Building className="w-4 h-4 shrink-0" />
                  <span>Units & Apartments</span>
                </AppNavLink>

                {/* Residents — management only */}
                {activeWorkspace?.permissions?.includes('members:view') && (
                  <AppNavLink to="/app/buildings/residents" className={navLinkClass}>
                    <UserCheck className="w-4 h-4 shrink-0" />
                    <span>Residents & Owners</span>
                  </AppNavLink>
                )}

                {/* Expenses & Contributions visible to all building members */}
                <AppNavLink to="/app/buildings/contributions" className={navLinkClass}>
                  <Receipt className="w-4 h-4 shrink-0" />
                  <span>Expenses & Contributions</span>
                </AppNavLink>

                {/* Maintenance visible to all building members */}
                <AppNavLink to="/app/buildings/maintenance" className={navLinkClass}>
                  <Wrench className="w-4 h-4 shrink-0" />
                  <span>Maintenance Dispatch</span>
                </AppNavLink>

                {/* The route filter uses verified review/assignment permissions. */}
                <AppNavLink to="/app/buildings/providers" className={navLinkClass}>
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Service Providers</span>
                </AppNavLink>

                {/* Calendar — all building members */}
                <AppNavLink to="/app/buildings/calendar" className={navLinkClass}>
                  <CalendarDays className="w-4 h-4 shrink-0" />
                  <span>Master Calendar</span>
                </AppNavLink>

                {/* Documents — all building members */}
                <AppNavLink to="/app/buildings/documents" className={navLinkClass}>
                  <FolderLock className="w-4 h-4 shrink-0" />
                  <span>Documents & Legal</span>
                </AppNavLink>

                {/* Announcements — all building members */}
                <AppNavLink to="/app/buildings/announcements" className={navLinkClass}>
                  <Megaphone className="w-4 h-4 shrink-0" />
                  <span>Announcements</span>
                </AppNavLink>

                {/* Assembly & Voting — all building members */}
                <AppNavLink to="/app/buildings/meetings" className={navLinkClass}>
                  <Vote className="w-4 h-4 shrink-0" />
                  <span>Assembly & Voting</span>
                </AppNavLink>

                {/* Financial Reports — owner/manager only */}
                {canSeeFinancialReports && (
                  <AppNavLink to="/app/buildings/reports" className={navLinkClass}>
                    <FileSpreadsheet className="w-4 h-4 shrink-0" />
                    <span>Financial Reports</span>
                  </AppNavLink>
                )}
              </div>
            )}
          </div>
        )}

        {/* ── NESTORA INTELLIGENCE SECTION — hidden from PROVIDER ── */}
        {!isProviderAccount && activeWorkspace && (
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
                <AppNavLink to="/app/intelligence" end className={navLinkClass}>
                  <Sparkles className="w-4 h-4 shrink-0 text-[#D9A66F]" />
                  <span>Copilot Command Center</span>
                </AppNavLink>
                {/* Action approvals — owner/manager/admin only */}
                {hasPermission('workspace:view') && pendingApprovalsCount > 0 && <AppNavLink to="/app/intelligence/actions" className={navLinkClass}><CheckCircle2 className="w-4 h-4 shrink-0" /><span className="flex-1">Action Approvals</span><span className="text-[10px] font-bold bg-[#D9A66F] text-[#202B25] px-1.5 py-0.5 rounded-full">{pendingApprovalsCount}</span></AppNavLink>}
              </div>
            )}
          </div>
        )}

        {/* ── PLATFORM ADMINISTRATION — PLATFORM_ADMIN only ── */}
        {!isProviderAccount && isPlatformAdmin && (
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
                <AppNavLink to="/app/admin/monitoring" className={navLinkClass}>
                  <Activity className="w-4 h-4 shrink-0" />
                  <span>System Monitoring</span>
                </AppNavLink>
                <AppNavLink to="/app/admin/tenants" className={navLinkClass}>
                  <Server className="w-4 h-4 shrink-0" />
                  <span>Tenant Fleet</span>
                </AppNavLink>
                <AppNavLink to="/app/admin/users" className={navLinkClass}>
                  <UserCircle className="w-4 h-4 shrink-0" />
                  <span>Global User Directory</span>
                </AppNavLink>
              </div>
            )}
          </div>
        )}

        {/* ── SHARED CORE & SETTINGS ── */}
        {!isProviderAccount && <div className="space-y-0.5" onClick={onCloseMobile}>
              {canSeeOwnerSharedCore && <AppNavLink to="/app/workspaces" className={navLinkClass}>
                <Layers className="w-4 h-4 shrink-0" />
                <span>Workspaces Hub</span>
              </AppNavLink>}

              {/* Members & Roles — management only */}
              {canSeeOwnerSharedCore && canManageMembers && (
                <AppNavLink to="/app/workspace/members" className={navLinkClass}>
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Members & Roles</span>
                </AppNavLink>
              )}

              <AppNavLink to="/app/notifications" className={navLinkClass}>
                <Bell className="w-4 h-4 shrink-0" />
                <span className="flex-1">Notification Center</span>
                {unreadNotificationsCount > 0 && (
                  <span className="text-[10px] font-bold bg-[#234B3A] text-white dark:bg-[#8FAF9A] dark:text-[#18231E] px-1.5 py-0.2 rounded-full">
                    {unreadNotificationsCount}
                  </span>
                )}
              </AppNavLink>

              {/* Audit Logs — admin & owner only */}
              {canSeeOwnerSharedCore && canSeeAuditLogs && (
                <AppNavLink to="/app/audit-logs" className={navLinkClass}>
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>Audit & Forensic Logs</span>
                </AppNavLink>
              )}

              <AppNavLink to="/app/profile" className={navLinkClass}>
                <UserCircle className="w-4 h-4 shrink-0" />
                <span>Profile & Account</span>
              </AppNavLink>
        </div>}
      </div>

      <div className="p-3 border-t border-[#E3EAE4] dark:border-[#354A3D] bg-[#F3F5F2]/40 dark:bg-[#18231E]/40">
        <p className="text-[10px] leading-4 text-[#78847C] dark:text-[#B1BDB4]">Workspace access follows the active membership and its backend permissions.</p>
      </div>
    </aside>
  );
};
