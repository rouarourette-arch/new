import React, { useState } from 'react';
import { Outlet, Navigate, useLocation, Link } from 'react-router-dom';
import { Sidebar } from '../components/navigation/Sidebar';
import { Header } from '../components/navigation/Header';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { X } from 'lucide-react';
import { hasWorkspaceTypeAccess } from '../app/onboardingRouting';
import { canAccessWorkspacePath, getWorkspaceTypeForPath, isOwnerOnlySharedCorePath } from '../services/workspaceNavigation';
import { useProviderNavigationAccess } from '../hooks/useProviderNavigationAccess';

export const AppLayout: React.FC = () => {
  const { isAuthenticated, isInitializing, currentUser } = useAuth();
  const { activeWorkspace, workspaces, isWorkspaceDataLoading, workspaceDataErrors } = useData();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const providerNavigation = useProviderNavigationAccess(currentUser?.id);

  if (isInitializing) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F5F2] dark:bg-[#18231E]">
        <div className="flex flex-col items-center gap-3 text-[#202B25] dark:text-[#F1F4F0]">
          <div className="w-8 h-8 rounded-full border-2 border-[#234B3A] dark:border-[#8FAF9A] border-t-transparent animate-spin" />
          <p className="text-sm font-medium">Loading session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth/login" state={{ from: location }} replace />;
  }

  const isAdminRoute = location.pathname.startsWith('/app/admin');
  const isDiscoveryRoute = /\/app\/(living|buildings)\/discovery$/.test(location.pathname);
  const isWorkspaceRoute = !isDiscoveryRoute && /\/app\/(living|buildings)(\/|$)/.test(location.pathname);
  const isProviderRoute = location.pathname.startsWith('/app/provider');
  const needsMembershipPermission = !isDiscoveryRoute && (Boolean(getWorkspaceTypeForPath(location.pathname)) || ['/app/workspace/members', '/app/audit-logs', '/app/intelligence', '/app/intelligence/actions'].includes(location.pathname));
  const ownerOnlySharedCorePath = isOwnerOnlySharedCorePath(location.pathname);
  const isWorkspaceOwner = currentUser?.isPlatformAdmin === true || ['OWNER', 'WORKSPACE_OWNER'].includes(activeWorkspace?.role?.toUpperCase() ?? '');
  if (isAdminRoute && !currentUser?.isPlatformAdmin) {
    return <Navigate to="/app" replace />;
  }
  if (ownerOnlySharedCorePath && activeWorkspace && !isWorkspaceOwner) return <Navigate to="/app/notifications" replace />;
  if (isWorkspaceRoute && !activeWorkspace) {
    return <Navigate to="/app" replace />;
  }

  // Prevent direct URL navigation into features unauthorized for active workspace type
  if (!isDiscoveryRoute && location.pathname.startsWith('/app/living') && !hasWorkspaceTypeAccess(activeWorkspace, 'LIVING')) {
    return <Navigate to="/app/buildings" replace />;
  }
  if (!isDiscoveryRoute && location.pathname.startsWith('/app/buildings') && !hasWorkspaceTypeAccess(activeWorkspace, 'BUILDING')) {
    return <Navigate to="/app/living" replace />;
  }

  if (isProviderRoute && providerNavigation.status === 'loading') {
    return <div role="status" className="flex min-h-screen items-center justify-center bg-[#F3F5F2] text-sm text-[#78847C] dark:bg-[#18231E] dark:text-[#B1BDB4]">Verifying Provider access…</div>;
  }
  if (isProviderRoute && providerNavigation.status === 'error' && !providerNavigation.available) {
    return <main className="flex min-h-screen items-center justify-center bg-[#F3F5F2] p-4 dark:bg-[#18231E]"><section className="max-w-md space-y-4 rounded-2xl border border-[#E3EAE4] bg-white p-6 text-center shadow-xl dark:border-[#354A3D] dark:bg-[#26372E]"><h1 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">Provider access could not be verified</h1><p role="alert" className="text-sm text-[#78847C] dark:text-[#B1BDB4]">{providerNavigation.error}</p><button type="button" onClick={providerNavigation.retry} className="rounded-xl bg-[#234B3A] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#234B3A] dark:bg-[#8FAF9A] dark:text-[#18231E]">Retry</button><Link to={activeWorkspace ? (activeWorkspace.type === 'BUILDING' ? '/app/buildings' : '/app/living') : '/welcome'} className="block text-sm font-semibold text-[#234B3A] hover:underline dark:text-[#8FAF9A]">Return to Nestora</Link></section></main>;
  }
  if (isProviderRoute && !providerNavigation.available) {
    return <Navigate to={activeWorkspace ? (activeWorkspace.type === 'BUILDING' ? '/app/buildings' : '/app/living') : '/welcome'} replace />;
  }

  const workspaceRouteAllowed = !needsMembershipPermission || canAccessWorkspacePath(location.pathname, activeWorkspace);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#F3F5F2] dark:bg-[#18231E]">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block shrink-0 h-full">
            <Sidebar providerNavigation={providerNavigation} />
      </div>

      {/* Mobile Drawer Sidebar */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10 animate-in slide-in-from-left duration-200">
            <Sidebar onCloseMobile={() => setMobileMenuOpen(false)} providerNavigation={providerNavigation} />
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="absolute top-3.5 right-3 p-1.5 rounded-lg text-[#78847C] dark:text-[#B1BDB4] hover:bg-black/5 dark:hover:bg-white/5"
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto space-y-6">
            {isWorkspaceDataLoading && <p role="status" className="text-xs text-[#78847C] dark:text-[#B1BDB4]">Loading workspace data from Nestora…</p>}
            {workspaceDataErrors.map((message) => <p key={message} role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">{message} Data may be incomplete. Retry by refreshing the page.</p>)}
            {workspaceRouteAllowed ? <Outlet /> : <section className="rounded-2xl border border-[#E3EAE4] bg-white p-6 dark:border-[#354A3D] dark:bg-[#26372E]"><h1 className="text-lg font-bold text-[#202B25] dark:text-[#F1F4F0]">This workspace page is unavailable</h1><p role="alert" className="mt-2 text-sm text-[#78847C] dark:text-[#B1BDB4]">The selected membership does not include the permission required for this page.</p><Link to="/app/workspaces" className="mt-4 inline-block text-sm font-semibold text-[#234B3A] hover:underline dark:text-[#8FAF9A]">View workspaces</Link></section>}
          </div>
        </main>
      </div>
    </div>
  );
};
