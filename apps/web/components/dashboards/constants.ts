/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { v4 as uuidv4 } from "uuid";
import { ANALYTICS_X_AXIS_VALUES } from "@plane/constants";
import type { TDashboardCard } from "@plane/types";
import { ChartXAxisProperty, ChartYAxisMetric } from "@plane/types";

type TOptions<T> = { value: T; label: string }[];

export const CHART_OPTIONS: TOptions<TDashboardCard["chart"]> = [
  { value: "number", label: "Number" },
  { value: "bar", label: "Bar chart" },
  { value: "pie", label: "Pie chart" },
];

export const METRIC_OPTIONS: TOptions<TDashboardCard["metric"]> = [
  { value: ChartYAxisMetric.WORK_ITEM_COUNT, label: "Tasks" },
  { value: ChartYAxisMetric.ESTIMATE_POINT_COUNT, label: "Points" },
];

export const STATUS_OPTIONS: TOptions<TDashboardCard["status"]> = [
  { value: "all", label: "All tasks" },
  { value: "open", label: "Open" },
  { value: "completed", label: "Completed" },
  { value: "overdue", label: "Overdue" },
];

const labelOf = <T>(options: TOptions<T>, value: T) => options.find((option) => option.value === value)?.label ?? "";

/** The title a card shows when nobody typed one. */
export const getDefaultCardTitle = (card: Omit<TDashboardCard, "id" | "title">) => {
  const metric = labelOf(METRIC_OPTIONS, card.metric);
  const subject = card.status === "all" ? metric : `${labelOf(STATUS_OPTIONS, card.status)} ${metric.toLowerCase()}`;
  if (card.chart === "number") return subject;
  return `${subject} by ${labelOf(ANALYTICS_X_AXIS_VALUES, card.x_axis).toLowerCase()}`;
};

export const NEW_CARD: Omit<TDashboardCard, "id"> = {
  title: "",
  chart: "bar",
  metric: ChartYAxisMetric.WORK_ITEM_COUNT,
  status: "open",
  x_axis: ChartXAxisProperty.ASSIGNEES,
  project_ids: [],
};

const POINTS = ChartYAxisMetric.ESTIMATE_POINT_COUNT;

/** What a new dashboard starts with. */
export const getStarterCards = (): TDashboardCard[] =>
  (
    [
      { chart: "number" },
      { chart: "number", status: "overdue" },
      { chart: "number", status: "completed" },
      { chart: "number", metric: POINTS },
      { chart: "pie", status: "all", x_axis: ChartXAxisProperty.STATE_GROUPS },
      { chart: "bar" },
      { chart: "bar", x_axis: ChartXAxisProperty.REVIEWER },
      { chart: "bar", metric: POINTS },
    ] satisfies Partial<TDashboardCard>[]
  ).map((card) => Object.assign({ id: uuidv4() }, NEW_CARD, card));
