"use client";

import { useState } from "react";
import { Button, Checkbox, CheckboxGroup, Input, Select, SelectItem, Switch } from "@nextui-org/react";
import { api } from "@/lib/api";
import type { ScheduleConfig, ScheduleType, ServiceName, ServiceSchedule } from "@/types/api";
import { errorMessage, NoticeLine, SettingsCard, type Notice } from "./shared";

const SERVICE_LABELS: Record<ServiceName, string> = {
  anime_episode_type: "Anime Episode Type",
  tv_status_tracker: "TV Status Tracker",
  size_overlay: "Size Overlay",
};

const TYPE_LABELS: Record<ScheduleType, string> = {
  daily: "Daily",
  hourly: "Hourly",
  weekly: "Weekly",
  monthly: "Monthly",
  cron: "Cron expression",
};

const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

function normalise(raw: Partial<ScheduleConfig>): ScheduleConfig {
  const type = (raw.type && raw.type in TYPE_LABELS ? raw.type : "daily") as ScheduleType;
  const times = Array.isArray(raw.times) ? raw.times : typeof raw.times === "string" ? [raw.times] : ["03:00"];
  const days = Array.isArray(raw.days) ? raw.days : typeof raw.days === "string" ? [raw.days] : ["monday"];
  const dates = Array.isArray(raw.dates) ? raw.dates : typeof raw.dates === "number" ? [raw.dates] : [1];
  return {
    type,
    times: times.map(String),
    minute: typeof raw.minute === "number" ? raw.minute : 0,
    days: days.map((d) => String(d).toLowerCase()),
    time: raw.time ? String(raw.time) : "03:00",
    dates,
    expression: raw.expression ?? "0 3 * * *",
  };
}

function payloadFor(s: ScheduleConfig): ScheduleConfig {
  switch (s.type) {
    case "daily":
      return { type: "daily", times: s.times };
    case "hourly":
      return { type: "hourly", minute: s.minute };
    case "weekly":
      return { type: "weekly", days: s.days, time: s.time };
    case "monthly":
      return { type: "monthly", dates: s.dates, time: s.time };
    case "cron":
      return { type: "cron", expression: s.expression };
  }
}

function formatNextRun(value: string | null): string {
  if (!value) return "Not scheduled";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

function ServiceScheduleCard({ service, initial }: { service: ServiceName; initial: ServiceSchedule }) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [schedule, setSchedule] = useState<ScheduleConfig>(() => normalise(initial.schedule));
  const [datesText, setDatesText] = useState(() => (normalise(initial.schedule).dates ?? []).join(", "));
  const [nextRun, setNextRun] = useState(initial.next_run);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const update = (patch: Partial<ScheduleConfig>) => setSchedule((s) => ({ ...s, ...patch }));
  const times = schedule.times ?? [];

  const handleToggle = async (value: boolean) => {
    setToggling(true);
    setNotice(null);
    try {
      await api.setServiceEnabled(service, value);
      setEnabled(value);
      setNotice({ type: "success", msg: value ? "Service enabled." : "Service disabled." });
      if (!value) setNextRun(null);
    } catch (err) {
      setNotice({ type: "error", msg: errorMessage(err) });
    } finally {
      setToggling(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const dates = datesText
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      const result = await api.updateSchedule(service, payloadFor({ ...schedule, dates }));
      setSchedule(normalise(result.schedule));
      if (result.schedule.dates) setDatesText(result.schedule.dates.join(", "));
      setNextRun(enabled ? result.next_run : null);
      setNotice({ type: "success", msg: "Schedule saved. The scheduler applies it within a minute." });
    } catch (err) {
      setNotice({ type: "error", msg: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard title={SERVICE_LABELS[service]}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Switch isSelected={enabled} isDisabled={toggling} onValueChange={handleToggle} size="sm">
          {enabled ? "Enabled" : "Disabled"}
        </Switch>
        <p className="text-sm text-zinc-400">
          Next run: <span className="text-zinc-200">{enabled ? formatNextRun(nextRun) : "Service disabled"}</span>
        </p>
      </div>

      <Select
        label="Repeat"
        size="sm"
        className="max-w-xs"
        selectedKeys={[schedule.type]}
        disallowEmptySelection
        onSelectionChange={(keys) => {
          const key = Array.from(keys)[0];
          if (key) update({ type: String(key) as ScheduleType });
        }}
      >
        {(Object.keys(TYPE_LABELS) as ScheduleType[]).map((t) => (
          <SelectItem key={t}>{TYPE_LABELS[t]}</SelectItem>
        ))}
      </Select>

      {schedule.type === "daily" && (
        <div className="space-y-2">
          {times.map((t, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input
                type="time"
                size="sm"
                aria-label={`Run time ${i + 1}`}
                className="max-w-[10rem]"
                value={t}
                onValueChange={(v) => update({ times: times.map((x, j) => (j === i ? v : x)) })}
              />
              <Button
                size="sm"
                variant="flat"
                isDisabled={times.length <= 1}
                onPress={() => update({ times: times.filter((_, j) => j !== i) })}
              >
                Remove
              </Button>
            </div>
          ))}
          <Button size="sm" variant="flat" onPress={() => update({ times: [...times, "12:00"] })}>
            Add time
          </Button>
        </div>
      )}

      {schedule.type === "hourly" && (
        <Input
          type="number"
          size="sm"
          label="Minute past the hour"
          min={0}
          max={59}
          className="max-w-xs"
          value={String(schedule.minute ?? 0)}
          onValueChange={(v) => update({ minute: Number(v) })}
        />
      )}

      {schedule.type === "weekly" && (
        <CheckboxGroup
          label="Days"
          orientation="horizontal"
          value={schedule.days ?? []}
          onValueChange={(v) => update({ days: v })}
        >
          {WEEKDAYS.map((d) => (
            <Checkbox key={d} value={d} className="capitalize">
              {d.slice(0, 3)}
            </Checkbox>
          ))}
        </CheckboxGroup>
      )}

      {schedule.type === "monthly" && (
        <Input
          size="sm"
          label="Days of the month"
          description="Comma-separated, for example 1, 15"
          className="max-w-xs"
          value={datesText}
          onValueChange={setDatesText}
        />
      )}

      {(schedule.type === "weekly" || schedule.type === "monthly") && (
        <Input
          type="time"
          size="sm"
          label="Time"
          className="max-w-[10rem]"
          value={schedule.time ?? "03:00"}
          onValueChange={(v) => update({ time: v })}
        />
      )}

      {schedule.type === "cron" && (
        <Input
          size="sm"
          label="Cron expression"
          description="minute hour day month weekday"
          className="max-w-xs font-mono"
          value={schedule.expression ?? ""}
          onValueChange={(v) => update({ expression: v })}
        />
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button color="primary" size="sm" isLoading={saving} onPress={handleSave}>
          Save schedule
        </Button>
        <NoticeLine notice={notice} />
      </div>
    </SettingsCard>
  );
}

export function SchedulesTab({ schedules }: { schedules: Record<ServiceName, ServiceSchedule> }) {
  return (
    <div className="space-y-4">
      {(Object.keys(SERVICE_LABELS) as ServiceName[]).map((svc) => (
        <ServiceScheduleCard key={svc} service={svc} initial={schedules[svc]} />
      ))}
    </div>
  );
}
