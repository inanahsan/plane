/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
import useSWR from "swr";
import { v4 as uuidv4 } from "uuid";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { IconButton } from "@makeplane/propel/components/icon-button";
import { DashboardsOutline, DeleteOutline, EditOutline } from "@makeplane/propel/icons";
import { Breadcrumbs } from "@plane/blocks/breadcrumb";
import { ConfirmDialog } from "@plane/blocks/dialog";
import { EmptyStateDetailed } from "@plane/blocks/empty-state";
import { Header } from "@plane/blocks/layout";
import { Select } from "@plane/blocks/select";
import { setToast } from "@plane/blocks/toast";
import { useTranslation } from "@plane/i18n";
import type { TDashboardCard, TWorkspaceDashboard } from "@plane/types";
// components
import { BreadcrumbLink } from "@/components/common/breadcrumb-link";
import { AppHeader } from "@/components/core/app-header";
import { ContentWrapper } from "@/components/core/content-wrapper";
// hooks
import { useAppRouter } from "@/hooks/use-app-router";
// services
import { AnalyticsService } from "@/services/analytics.service";
// local imports
import { DashboardCard } from "./card";
import { DashboardCardModal } from "./card-modal";
import { getStarterCards } from "./constants";
import { DashboardNameModal } from "./name-modal";

const analyticsService = new AnalyticsService();

type Props = {
  workspaceSlug: string;
  dashboardId?: string;
};

type TOpenModal = { type: "create" | "rename" | "delete" } | { type: "card"; card?: TDashboardCard };

export const DashboardsRoot = observer(function DashboardsRoot(props: Props) {
  const { workspaceSlug, dashboardId } = props;
  const router = useAppRouter();
  const { t } = useTranslation();
  // states
  const [modal, setModal] = useState<TOpenModal | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    data: dashboards,
    error,
    mutate,
  } = useSWR(`WORKSPACE_DASHBOARDS_${workspaceSlug}`, () => analyticsService.getDashboards(workspaceSlug));
  const dashboard = dashboards?.find((d) => d.id === dashboardId) ?? dashboards?.[0];

  const closeModal = () => setModal(null);
  const openDashboard = (id: string) => router.push(`/${workspaceSlug}/dashboards/${id}/`);

  /** Runs a change, then closes the open modal; on failure the modal stays open so nothing typed is lost. */
  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      closeModal();
    } catch {
      setToast({ type: "error", title: t("common.error.label"), message: "The dashboard wasn't saved. Try again." });
    }
  };

  const createDashboard = (name: string) =>
    run(async () => {
      const created = await analyticsService.createDashboard(workspaceSlug, {
        name,
        query_dict: { cards: getStarterCards() },
      });
      await mutate((prev) => [created, ...(prev ?? [])], { revalidate: false });
      openDashboard(created.id);
    });

  const updateDashboard = (data: Partial<TWorkspaceDashboard>) =>
    run(async () => {
      if (!dashboard) return;
      const updated = await analyticsService.updateDashboard(workspaceSlug, dashboard.id, data);
      await mutate((prev) => prev?.map((d) => (d.id === updated.id ? updated : d)), { revalidate: false });
    });

  const updateCards = (getCards: (cards: TDashboardCard[]) => TDashboardCard[]) =>
    updateDashboard({ query_dict: { cards: getCards(dashboard?.query_dict.cards ?? []) } });

  const saveCard = (data: Omit<TDashboardCard, "id">) => {
    const id = modal?.type === "card" ? modal.card?.id : undefined;
    return updateCards((cards) =>
      id ? cards.map((card) => (card.id === id ? { ...data, id } : card)) : [...cards, { ...data, id: uuidv4() }]
    );
  };

  const deleteDashboard = async () => {
    if (!dashboard) return;
    setIsDeleting(true);
    await run(async () => {
      await analyticsService.deleteDashboard(workspaceSlug, dashboard.id);
      await mutate((prev) => prev?.filter((d) => d.id !== dashboard.id), { revalidate: false });
      router.push(`/${workspaceSlug}/dashboards/`);
    });
    setIsDeleting(false);
  };

  return (
    <>
      <AppHeader
        header={
          <Header>
            <Header.LeftItem>
              <div className={dashboard && "max-md:hidden"}>
                <Breadcrumbs>
                  <Breadcrumbs.Item
                    component={
                      <BreadcrumbLink
                        label={t("dashboards")}
                        icon={<DashboardsOutline className="size-4 text-tertiary" />}
                      />
                    }
                  />
                </Breadcrumbs>
              </div>
              {dashboards && dashboard && (
                <>
                  <Select<TWorkspaceDashboard>
                    getValues={() => dashboards}
                    value={dashboard}
                    onChange={(id) => id && openDashboard(id)}
                    getOptionValue={(d) => d.id}
                    getOptionLabel={(d) => d.name}
                    pinSelected={false}
                  >
                    <Select.Trigger<TWorkspaceDashboard> variant="select-md" className="w-auto max-w-32 md:max-w-60">
                      {(selected) => <span className="truncate">{selected[0]?.name}</span>}
                    </Select.Trigger>
                  </Select>
                  <IconButton
                    variant="ghost"
                    size="sm"
                    aria-label="Rename dashboard"
                    icon={<EditOutline />}
                    onClick={() => setModal({ type: "rename" })}
                  />
                  <IconButton
                    variant="ghost"
                    size="sm"
                    aria-label="Delete dashboard"
                    icon={<DeleteOutline />}
                    onClick={() => setModal({ type: "delete" })}
                  />
                </>
              )}
            </Header.LeftItem>
            {dashboard && (
              <Header.RightItem>
                {/* no room for both buttons on a phone */}
                <div className="max-md:hidden">
                  <Button
                    variant="secondary"
                    size="md"
                    stretch="auto"
                    label="New dashboard"
                    onClick={() => setModal({ type: "create" })}
                  />
                </div>
                <Button
                  variant="primary"
                  size="md"
                  stretch="auto"
                  label="Add card"
                  onClick={() => setModal({ type: "card" })}
                />
              </Header.RightItem>
            )}
          </Header>
        }
      />
      <ContentWrapper>
        {error ? (
          <p className="m-auto text-body-sm-regular text-tertiary">Couldn&apos;t load dashboards.</p>
        ) : dashboard ? (
          <div className="size-full overflow-y-auto p-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {dashboard.query_dict.cards.map((card) => (
                <DashboardCard
                  key={card.id}
                  card={card}
                  workspaceSlug={workspaceSlug}
                  onEdit={() => setModal({ type: "card", card })}
                  onRemove={() => void updateCards((cards) => cards.filter((c) => c.id !== card.id))}
                />
              ))}
            </div>
          </div>
        ) : (
          dashboards && (
            <EmptyStateDetailed
              assetKey="dashboard"
              title="Create your first dashboard"
              description="See open, overdue and completed tasks, and who is working on what. Everyone in the workspace except guests can see and edit dashboards."
              actions={[{ label: "New dashboard", onClick: () => setModal({ type: "create" }) }]}
            />
          )
        )}
      </ContentWrapper>
      {modal?.type === "create" && <DashboardNameModal onClose={closeModal} onSubmit={createDashboard} />}
      {modal?.type === "rename" && (
        <DashboardNameModal
          name={dashboard?.name}
          onClose={closeModal}
          onSubmit={(name) => updateDashboard({ name })}
        />
      )}
      {modal?.type === "card" && <DashboardCardModal card={modal.card} onClose={closeModal} onSubmit={saveCard} />}
      <ConfirmDialog
        isOpen={modal?.type === "delete"}
        handleClose={closeModal}
        handleSubmit={deleteDashboard}
        isSubmitting={isDeleting}
        title="Delete dashboard"
        content={<>Delete &ldquo;{dashboard?.name}&rdquo; for everyone? Your tasks are not affected.</>}
      />
    </>
  );
});
