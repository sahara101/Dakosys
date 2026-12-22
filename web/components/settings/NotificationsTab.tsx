"use client";

import { useState } from "react";
import { Button, Input, Switch } from "@nextui-org/react";
import { api } from "@/lib/api";
import type { SettingsResponse } from "@/types/api";
import { errorMessage, NoticeLine, SettingsCard, type Notice } from "./shared";

export function NotificationsTab({ initial }: { initial: SettingsResponse["notifications"] }) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [webhookSet, setWebhookSet] = useState(initial.webhook_set);
  const [webhook, setWebhook] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const typed = webhook.trim();

  const handleTest = async () => {
    setTesting(true);
    setNotice(null);
    try {
      const result = await api.testNotifications(typed || undefined);
      setNotice(
        result.success
          ? { type: "success", msg: "Test message sent. Check your Discord channel." }
          : { type: "error", msg: result.error ?? "Test failed" },
      );
    } catch (err) {
      setNotice({ type: "error", msg: errorMessage(err) });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      await api.updateNotifications(enabled, typed || undefined);
      if (typed) setWebhookSet(true);
      setWebhook("");
      setNotice({ type: "success", msg: "Notification settings saved." });
    } catch (err) {
      setNotice({ type: "error", msg: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard
      title="Discord notifications"
      description="DAKOSYS posts mapping errors, new episodes and TV status changes to a Discord webhook."
    >
      <Switch isSelected={enabled} onValueChange={setEnabled} size="sm">
        Send notifications
      </Switch>
      <Input
        type="password"
        size="sm"
        label="Webhook URL"
        autoComplete="off"
        description={
          webhookSet
            ? "A webhook is saved. Leave empty to keep it, or paste a new URL to replace it."
            : "In Discord: Channel settings → Integrations → Webhooks → Copy URL."
        }
        placeholder={webhookSet ? "Saved webhook (hidden)" : "https://discord.com/api/webhooks/..."}
        value={webhook}
        onValueChange={setWebhook}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button color="primary" size="sm" isLoading={saving} onPress={handleSave}>
          Save
        </Button>
        <Button size="sm" variant="flat" isLoading={testing} isDisabled={!typed && !webhookSet} onPress={handleTest}>
          Send test
        </Button>
        <NoticeLine notice={notice} />
      </div>
    </SettingsCard>
  );
}
