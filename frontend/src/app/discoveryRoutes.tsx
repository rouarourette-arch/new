import React from 'react';
import { WorkspaceDiscoveryPage } from '../pages/shared-core/WorkspaceDiscoveryPage';

export const workspaceDiscoveryRoutes = [
  { path: 'living/discovery', element: <WorkspaceDiscoveryPage type="LIVING" /> },
  { path: 'buildings/discovery', element: <WorkspaceDiscoveryPage type="BUILDING" /> },
] as const;
