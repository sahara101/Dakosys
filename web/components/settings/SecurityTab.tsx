"use client";

import { useState } from "react";
import { Button, Input } from "@nextui-org/react";
import { api } from "@/lib/api";
import { useAuth } from "@/components/auth/AuthProvider";
import type { SettingsResponse } from "@/types/api";
import { errorMessage, NoticeLine, SettingsCard, type Notice } from "./shared";

const MIN_PASSWORD_LENGTH = 8;

export function SecurityTab({ initial }: { initial: SettingsResponse["auth"] }) {
  const { refresh } = useAuth();
  const [localEnabled, setLocalEnabled] = useState(initial.local_enabled);
  const [username, setUsername] = useState(initial.local_username || "admin");
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD_LENGTH;
  const mismatch = confirm.length > 0 && confirm !== password;
  const canSave =
    username.trim().length > 0 &&
    password.length >= MIN_PASSWORD_LENGTH &&
    confirm === password &&
    (!localEnabled || current.length > 0);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const r = await api.updateCredentials(current, username.trim(), password);
      setLocalEnabled(true);
      setUsername(r.username);
      setCurrent("");
      setPassword("");
      setConfirm("");
      setNotice({ type: "success", msg: "Login saved. Other signed-in sessions were signed out." });
      await refresh();
    } catch (err) {
      setNotice({ type: "error", msg: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <SettingsCard title="Dashboard access">
        <ul className="text-sm text-zinc-300 space-y-1">
          <li>
            Username and password:{" "}
            <span className={localEnabled ? "text-green-400" : "text-zinc-500"}>
              {localEnabled ? `enabled (${username})` : "not set"}
            </span>
          </li>
          <li>
            Single sign-on:{" "}
            <span className={initial.oidc_enabled ? "text-green-400" : "text-zinc-500"}>
              {initial.oidc_enabled ? `enabled (${initial.oidc_name})` : "not configured"}
            </span>
          </li>
        </ul>
        {!initial.enabled && !localEnabled && (
          <p className="text-sm text-amber-400">
            The dashboard is open to anyone who can reach it. Set a password below to protect it.
          </p>
        )}
        <p className="text-xs text-zinc-500">Single sign-on is configured in the Config editor under web_ui.auth.oidc.</p>
      </SettingsCard>

      <SettingsCard
        title={localEnabled ? "Change login" : "Set a login"}
        description={`Passwords need at least ${MIN_PASSWORD_LENGTH} characters. Saving signs out every other session.`}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSave && !saving) void handleSave();
          }}
        >
          <Input size="sm" label="Username" autoComplete="username" value={username} onValueChange={setUsername} />
          {localEnabled && (
            <Input
              type="password"
              size="sm"
              label="Current password"
              autoComplete="current-password"
              value={current}
              onValueChange={setCurrent}
            />
          )}
          <Input
            type="password"
            size="sm"
            label="New password"
            autoComplete="new-password"
            isInvalid={tooShort}
            errorMessage={tooShort ? `At least ${MIN_PASSWORD_LENGTH} characters` : undefined}
            value={password}
            onValueChange={setPassword}
          />
          <Input
            type="password"
            size="sm"
            label="Confirm new password"
            autoComplete="new-password"
            isInvalid={mismatch}
            errorMessage={mismatch ? "Passwords do not match" : undefined}
            value={confirm}
            onValueChange={setConfirm}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" color="primary" size="sm" isLoading={saving} isDisabled={!canSave}>
              Save login
            </Button>
            <NoticeLine notice={notice} />
          </div>
        </form>
      </SettingsCard>
    </div>
  );
}
