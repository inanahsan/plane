/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
import { observer } from "mobx-react";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Dialog, DialogContent } from "@makeplane/propel/components/dialog";
import { InputField } from "@makeplane/propel/components/input-field";
import { Select } from "@plane/blocks/select";
import { ANALYTICS_X_AXIS_VALUES } from "@plane/constants";
import { useTranslation } from "@plane/i18n";
import type { TDashboardCard } from "@plane/types";
// components
import { ProjectSelect } from "@/components/analytics/select/project";
// hooks
import { useProject } from "@/hooks/store/use-project";
// local imports
import { CHART_OPTIONS, getDefaultCardTitle, METRIC_OPTIONS, NEW_CARD, STATUS_OPTIONS } from "./constants";

type TOption<T> = { value: T; label: string };

function OptionSelect<T extends string>(props: {
  label: string;
  options: TOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  const { label, options, value, onChange } = props;
  return (
    <div className="space-y-1">
      <div className="text-body-xs-medium text-tertiary">{label}</div>
      <Select<TOption<T>>
        getValues={() => options}
        value={options.find((option) => option.value === value) ?? null}
        onChange={(id) => {
          const option = options.find((o) => o.value === id);
          if (option) onChange(option.value);
        }}
        getOptionValue={(option) => option.value}
        getOptionLabel={(option) => option.label}
        showSearch={false}
        pinSelected={false}
      >
        <Select.Trigger<TOption<T>> variant="select-md" className="w-full">
          {(selected) => <span className="truncate">{selected[0]?.label}</span>}
        </Select.Trigger>
      </Select>
    </div>
  );
}

type Props = {
  card?: TDashboardCard;
  onClose: () => void;
  onSubmit: (card: Omit<TDashboardCard, "id">) => Promise<void>;
};

/** Mount it to open it, so the form always starts from `card`. */
export const DashboardCardModal = observer(function DashboardCardModal(props: Props) {
  const { card, onClose, onSubmit } = props;
  const { t } = useTranslation();
  const { joinedProjectIds } = useProject();
  // states
  const [form, setForm] = useState<Omit<TDashboardCard, "id">>(card ?? NEW_CARD);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const update = (data: Partial<TDashboardCard>) => setForm((prev) => ({ ...prev, ...data }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    await onSubmit({ ...form, title: form.title.trim() });
    setIsSubmitting(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="md">
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-5">
            <h3 className="text-h5-medium text-secondary">{card ? "Edit card" : "Add card"}</h3>
            <InputField
              size="lg"
              orientation="vertical"
              name="title"
              aria-label={t("common.title")}
              value={form.title}
              maxLength={255}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => update({ title: e.target.value })}
              placeholder={getDefaultCardTitle(form)}
            />
            <div className="grid grid-cols-2 gap-4">
              <OptionSelect
                label="Card type"
                options={CHART_OPTIONS}
                value={form.chart}
                onChange={(chart) => update({ chart })}
              />
              <OptionSelect
                label="Measure"
                options={METRIC_OPTIONS}
                value={form.metric}
                onChange={(metric) => update({ metric })}
              />
              <OptionSelect
                label="Include"
                options={STATUS_OPTIONS}
                value={form.status}
                onChange={(status) => update({ status })}
              />
              {form.chart !== "number" && (
                <OptionSelect
                  label="Group by"
                  options={ANALYTICS_X_AXIS_VALUES}
                  value={form.x_axis}
                  onChange={(x_axis) => update({ x_axis })}
                />
              )}
            </div>
            <div className="space-y-1">
              <div className="text-body-xs-medium text-tertiary">{t("common.projects")}</div>
              <ProjectSelect
                value={form.project_ids}
                onChange={(val) => update({ project_ids: val ?? [] })}
                projectIds={joinedProjectIds}
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 border-t-[0.5px] border-subtle px-5 py-4">
            <Button variant="secondary" size="sm" stretch="auto" label={t("common.cancel")} onClick={onClose} />
            <Button
              variant="primary"
              size="sm"
              stretch="auto"
              type="submit"
              label={card ? "Save card" : "Add card"}
              loading={isSubmitting}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
});
