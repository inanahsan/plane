/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { observer } from "mobx-react";
import { useParams } from "next/navigation";
import { useTranslation } from "@plane/i18n";
import { Row } from "@plane/blocks/layout";
import type { IIssueDisplayProperties } from "@plane/types";
import { useProjectEstimates } from "@/hooks/store/estimates";
import { useProject } from "@/hooks/store/use-project";

export type TListColumn = { key: string; label: string; width: number };

/** Room for the name side of a row, plus the row padding and the quick actions. */
const LIST_FIXED_WIDTH_PX = 520;

export const getListMinWidth = (columns: TListColumn[]) =>
  columns.reduce((sum, column) => sum + column.width, LIST_FIXED_WIDTH_PX);

/** The property columns of the list, shared by the header and every row so they stay aligned. */
export function useListColumns(
  displayProperties: IIssueDisplayProperties | undefined,
  isEpic: boolean = false
): TListColumn[] {
  const { projectId } = useParams();
  const { t } = useTranslation();
  const { getProjectById } = useProject();
  const { areEstimateEnabledByProjectId } = useProjectEstimates();

  if (!displayProperties) return [];
  const project = projectId ? getProjectById(projectId.toString()) : undefined;
  // without a project in the route the list mixes projects, so the column stays and a row may leave it blank
  const hasModules = !isEpic && (!projectId || !!project?.module_view);
  const hasCycles = !isEpic && (!projectId || !!project?.cycle_view);
  const hasEstimates = !!projectId && areEstimateEnabledByProjectId(projectId.toString());

  return [
    { key: "assignee", label: t("common.assignees"), width: 100, isShown: displayProperties.assignee },
    // shortcut: follows the Assignee toggle, give it its own display property if people want to hide it alone
    { key: "reviewer", label: "Reviewers", width: 90, isShown: displayProperties.assignee && !isEpic },
    { key: "start_date", label: t("common.order_by.start_date"), width: 125, isShown: displayProperties.start_date },
    { key: "due_date", label: t("common.order_by.due_date"), width: 125, isShown: displayProperties.due_date },
    { key: "priority", label: t("common.priority"), width: 100, isShown: displayProperties.priority },
    { key: "estimate", label: t("common.estimate"), width: 90, isShown: displayProperties.estimate && hasEstimates },
    { key: "modules", label: t("common.modules"), width: 130, isShown: displayProperties.modules && hasModules },
    { key: "cycle", label: t("common.cycle"), width: 130, isShown: displayProperties.cycle && hasCycles },
  ].filter((column) => column.isShown);
}

export const ListColumnHeader = observer(function ListColumnHeader(props: { columns: TListColumn[] }) {
  const { t } = useTranslation();
  return (
    <Row className="sticky top-0 z-[3] flex h-9 items-center gap-2 border-b border-subtle bg-surface-1 text-caption-md-regular text-tertiary">
      <span className="min-w-0 flex-1 pl-5">{t("name")}</span>
      <div className="flex shrink-0 items-center">
        {props.columns.map((column) => (
          <span key={column.key} className="shrink-0 truncate pr-2" style={{ width: column.width }}>
            {column.label}
          </span>
        ))}
      </div>
      {/* stands in for the rows' quick actions */}
      <span aria-hidden="true" className="w-7 shrink-0" />
    </Row>
  );
});
