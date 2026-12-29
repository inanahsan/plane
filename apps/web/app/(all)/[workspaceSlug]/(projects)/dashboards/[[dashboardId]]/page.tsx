/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
// components
import { PageHead } from "@/components/core/page-title";
import { DashboardsRoot } from "@/components/dashboards/root";
// hooks
import { useWorkspace } from "@/hooks/store/use-workspace";
import type { Route } from "./+types/page";

function WorkspaceDashboardsPage({ params }: Route.ComponentProps) {
  const { currentWorkspace } = useWorkspace();

  return (
    <>
      <PageHead title={currentWorkspace?.name ? `${currentWorkspace.name} - Dashboards` : undefined} />
      <DashboardsRoot workspaceSlug={params.workspaceSlug} dashboardId={params.dashboardId} />
    </>
  );
}

export default observer(WorkspaceDashboardsPage);
