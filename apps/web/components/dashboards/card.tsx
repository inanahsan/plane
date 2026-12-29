/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useMemo } from "react";
import { orderBy } from "lodash-es";
import { observer } from "mobx-react";
import { useTheme } from "next-themes";
import useSWR from "swr";
// plane imports
import { IconButton } from "@makeplane/propel/components/icon-button";
import { DeleteOutline, EditOutline } from "@makeplane/propel/icons";
import { PieChart } from "@plane/blocks/charts/pie-chart";
import { Loader } from "@plane/blocks/skeleton";
import { CHART_COLOR_PALETTES, CHART_X_AXIS_DATE_PROPERTIES, STATE_GROUPS } from "@plane/constants";
import type { TChart, TChartDatum, TDashboardCard, TStateGroups } from "@plane/types";
import { ChartXAxisProperty } from "@plane/types";
import { cn } from "@plane/utils";
// components
import { generateBarColor } from "@/components/analytics/work-items/utils";
import { generateExtendedColors, parseChartData } from "@/components/chart/utils";
// hooks
import { useProjectState } from "@/hooks/store/use-project-state";
// services
import { AnalyticsService } from "@/services/analytics.service";
// local imports
import { getDefaultCardTitle, METRIC_OPTIONS } from "./constants";

const analyticsService = new AnalyticsService();

/** Points are floats, so 0.1 + 0.2 must not show as 0.30000000000000004. */
const round = (value: number) => Math.round(value * 100) / 100;

type Props = {
  card: TDashboardCard;
  workspaceSlug: string;
  onEdit: () => void;
  onRemove: () => void;
};

export const DashboardCard = observer(function DashboardCard(props: Props) {
  const { card, workspaceSlug, onEdit, onRemove } = props;
  const { chart, metric, status, project_ids } = card;
  // each work item has exactly one project, so a number card can add the project counts up
  const x_axis = chart === "number" ? ChartXAxisProperty.PROJECTS : card.x_axis;
  // store hooks
  const { workspaceStates } = useProjectState();
  const { resolvedTheme } = useTheme();

  const params = {
    x_axis,
    y_axis: metric,
    status,
    ...(project_ids.length > 0 && { project_ids: project_ids.join(",") }),
  };
  const { data, error } = useSWR(["DASHBOARD_CARD", workspaceSlug, params], () =>
    analyticsService.getAdvanceAnalyticsCharts<TChart>(workspaceSlug, "custom-work-items", params)
  );

  const rows = useMemo(() => {
    const parsed = parseChartData(data, x_axis, null, null).data.map((row) =>
      Object.assign(row, { count: round(row.count) })
    );
    // dates stay in order; everything else goes biggest first
    if (CHART_X_AXIS_DATE_PROPERTIES.includes(x_axis)) return parsed;
    return orderBy(
      parsed.filter((row) => row.count > 0),
      "count",
      "desc"
    );
  }, [data, x_axis]);

  const palette = CHART_COLOR_PALETTES[0][resolvedTheme === "dark" ? "dark" : "light"];
  const sliceColors = generateExtendedColors(palette, rows.length);
  const getColor = (row: TChartDatum) => {
    if (x_axis === ChartXAxisProperty.STATE_GROUPS) return STATE_GROUPS[row.key as TStateGroups]?.color ?? palette[0];
    if (chart === "pie" && x_axis !== ChartXAxisProperty.PRIORITY && x_axis !== ChartXAxisProperty.STATES)
      return sliceColors[rows.findIndex((r) => r.key === row.key)] ?? palette[0];
    return generateBarColor(row.key, { x_axis, y_axis: metric }, palette, workspaceStates);
  };

  const title = card.title || getDefaultCardTitle(card);
  const metricLabel = METRIC_OPTIONS.find((option) => option.value === metric)?.label ?? "";

  let content: React.ReactNode;
  if (error) content = <p className="m-auto text-body-xs-regular text-tertiary">Couldn&apos;t load this card.</p>;
  else if (!data)
    content = (
      <Loader className="size-full">
        <Loader.Item height="100%" width="100%" />
      </Loader>
    );
  else if (chart === "number")
    content = (
      <p className="text-h2-bold text-primary">
        {round(rows.reduce((sum, row) => sum + row.count, 0)).toLocaleString()}
      </p>
    );
  else if (rows.length === 0) content = <p className="m-auto text-body-xs-regular text-tertiary">No tasks to show.</p>;
  else if (chart === "bar") {
    const max = Math.max(...rows.map((row) => row.count));
    // rows rather than BarChart: its axis drops names once a team has more than a few people
    content = (
      <ul className="size-full space-y-2.5 overflow-y-auto pr-1">
        {rows.map((row) => (
          <li key={row.key} className="flex items-center gap-3 text-body-xs-regular">
            <span className="w-32 shrink-0 truncate" title={row.name}>
              {row.name}
            </span>
            <span className="h-4 min-w-0 flex-1">
              <span
                className="block h-full rounded-xs"
                style={{ width: `${(row.count / max) * 100}%`, backgroundColor: getColor(row) }}
              />
            </span>
            <span className="w-10 shrink-0 text-right text-secondary">{row.count}</span>
          </li>
        ))}
      </ul>
    );
  } else
    content = (
      <div className="grid size-full grid-cols-2 gap-4">
        <PieChart
          className="size-full"
          dataKey="count"
          data={rows}
          cells={rows.map((row) => ({ key: row.key, fill: getColor(row) }))}
          margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
          tooltipLabel={metricLabel}
          innerRadius="50%"
          paddingAngle={2}
          cornerRadius={4}
          showLabel={false}
        />
        <ul className="my-auto max-h-full space-y-2 overflow-y-auto">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-2 text-body-xs-regular">
              <span className="size-2.5 shrink-0 rounded-xs" style={{ backgroundColor: getColor(row) }} />
              <span className="min-w-0 flex-1 truncate">{row.name}</span>
              <span className="text-secondary">{row.count}</span>
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <section
      aria-label={title}
      className={cn("group flex flex-col gap-3 rounded-lg border border-subtle bg-layer-2 p-4", {
        "md:col-span-2": chart !== "number",
      })}
    >
      <div className="flex h-6 items-center gap-1">
        <h3 className="min-w-0 flex-1 truncate text-body-sm-medium text-secondary">{title}</h3>
        <div className="flex shrink-0 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100">
          <IconButton variant="ghost" size="xs" aria-label="Edit card" icon={<EditOutline />} onClick={onEdit} />
          <IconButton variant="ghost" size="xs" aria-label="Remove card" icon={<DeleteOutline />} onClick={onRemove} />
        </div>
      </div>
      <div className={cn("flex", chart === "number" ? "h-12 items-center" : "h-64")}>{content}</div>
    </section>
  );
});
