/**
 * Copyright (c) 2023-present Plane Software, Inc. and contributors
 * SPDX-License-Identifier: AGPL-3.0-only
 * See the LICENSE file for details.
 */

import { useState } from "react";
// plane imports
import { Button } from "@makeplane/propel/components/button";
import { Dialog, DialogContent } from "@makeplane/propel/components/dialog";
import { InputField } from "@makeplane/propel/components/input-field";
import { useTranslation } from "@plane/i18n";

type Props = {
  name?: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
};

/** Mount it to open it. Creates a dashboard, or renames one when `name` is given. */
export function DashboardNameModal(props: Props) {
  const { name: currentName, onClose, onSubmit } = props;
  const { t } = useTranslation();
  // states
  const [name, setName] = useState(currentName ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSubmitting(true);
    await onSubmit(name.trim());
    setIsSubmitting(false);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="sm">
        <form onSubmit={handleSubmit}>
          <div className="space-y-4 p-5">
            <h3 className="text-h5-medium text-secondary">{currentName ? "Rename dashboard" : "New dashboard"}</h3>
            <InputField
              size="lg"
              orientation="vertical"
              name="name"
              aria-label="Dashboard name"
              placeholder="Dashboard name"
              value={name}
              maxLength={255}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setName(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-end gap-2 border-t-[0.5px] border-subtle px-5 py-4">
            <Button variant="secondary" size="sm" stretch="auto" label={t("common.cancel")} onClick={onClose} />
            <Button
              variant="primary"
              size="sm"
              stretch="auto"
              type="submit"
              label={currentName ? "Rename" : "Create dashboard"}
              disabled={!name.trim()}
              loading={isSubmitting}
            />
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
