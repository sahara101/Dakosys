"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Spinner, Tab, Tabs } from "@nextui-org/react";
import { api } from "@/lib/api";
import type { SettingsResponse } from "@/types/api";
import { errorMessage } from "@/components/settings/shared";
import { SchedulesTab } from "@/components/settings/SchedulesTab";
import { NotificationsTab } from "@/components/settings/NotificationsTab";
import { PlexTab } from "@/components/settings/PlexTab";
import { SecurityTab } from "@/components/settings/SecurityTab";

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setSettings(await api.getSettings());
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-3xl font-bold text-white">Settings</h1>
        <p className="text-zinc-400 mt-1">
          Common settings. Everything else is in the Config editor.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-3">
          <p className="text-red-400 text-sm">{error}</p>
          <Button size="sm" variant="flat" onPress={() => void load()}>
            Retry
          </Button>
        </div>
      )}

      {!settings && !error && <Spinner label="Loading settings" />}

      {settings && (
        <Tabs aria-label="Settings sections" variant="underlined" color="primary">
          <Tab key="schedules" title="Schedules">
            <SchedulesTab schedules={settings.schedules} />
          </Tab>
          <Tab key="notifications" title="Notifications">
            <NotificationsTab initial={settings.notifications} />
          </Tab>
          <Tab key="plex" title="Plex">
            <PlexTab initial={settings.plex} />
          </Tab>
          <Tab key="security" title="Security">
            <SecurityTab initial={settings.auth} />
          </Tab>
        </Tabs>
      )}
    </div>
  );
}
