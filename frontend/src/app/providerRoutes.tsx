import { ProviderAssignmentPage } from '../pages/shared-core/ProviderAssignmentPage';
import { ProviderDiscoveryPage } from '../pages/shared-core/ProviderDiscoveryPage';
import { ProviderHomePage } from '../pages/shared-core/ProviderHomePage';
import { ProviderSetupPage } from '../pages/shared-core/ProviderSetupPage';

export const providerRoutes = [
  { path: 'provider', element: <ProviderHomePage /> },
  { path: 'provider/setup', element: <ProviderSetupPage /> },
  { path: 'provider/discovery', element: <ProviderDiscoveryPage /> },
  { path: 'provider/assignments/:assignmentId', element: <ProviderAssignmentPage /> },
];
