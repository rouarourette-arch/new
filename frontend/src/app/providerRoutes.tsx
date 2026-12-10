import { ProviderAssignmentPage } from '../pages/shared-core/ProviderAssignmentPage';
import { ProviderDiscoveryPage } from '../pages/shared-core/ProviderDiscoveryPage';
import { ProviderHomePage } from '../pages/shared-core/ProviderHomePage';
import { ProviderAssignedWorkPage } from '../pages/shared-core/ProviderAssignedWorkPage';
import { ProviderSetupPage } from '../pages/shared-core/ProviderSetupPage';
import { ProviderWorkHistoryPage } from '../pages/shared-core/ProviderWorkHistoryPage';
import { ProviderRatingsPage } from '../pages/shared-core/ProviderRatingsPage';

export const providerRoutes = [
  { path: 'provider', element: <ProviderHomePage /> },
  { path: 'provider/assigned-work', element: <ProviderAssignedWorkPage /> },
  { path: 'provider/setup', element: <ProviderSetupPage /> },
  { path: 'provider/discovery', element: <ProviderDiscoveryPage /> },
  { path: 'provider/history', element: <ProviderWorkHistoryPage /> },
  { path: 'provider/ratings', element: <ProviderRatingsPage /> },
  { path: 'provider/assignments/:assignmentId', element: <ProviderAssignmentPage /> },
];
