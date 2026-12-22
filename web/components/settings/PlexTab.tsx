"use client";

import { useState } from "react";
import { Button, Input } from "@nextui-org/react";
import { api } from "@/lib/api";
import type { SettingsResponse } from "@/types/api";
import { errorMessage, NoticeLine, SettingsCard, type Notice } from "./shared";

export function PlexTab({ initial }: { initial: SettingsResponse["plex"] }) {
  const [url, setUrl] = useState(initial.url);
  const [token, setToken] = useState("");
  const [tokenSet, setTokenSet] = useState(initial.token_set);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  const typedToken = token.trim() || undefined;

  const handleTest = async () => {
    setTesting(true);
    setNotice(null);
    try {
      const r = await api.testPlex(url, typedToken);
      setNotice(
        r.success
          ? { type: "success", msg: `Connected to ${r.server} (Plex ${r.version}), ${r.libraries} movie/TV libraries.` }
          : { type: "error", msg: r.error ?? "Connection failed" },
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
      await api.updatePlex(url, typedToken);
      if (typedToken) setTokenSet(true);
      setToken("");
      setNotice({ type: "success", msg: "Plex settings saved. They apply from the next service run." });
    } catch (err) {
      setNotice({ type: "error", msg: errorMessage(err) });
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingsCard title="Plex server" description="The server DAKOSYS reads libraries and shows from.">
      <Input
        size="sm"
        label="Server URL"
        placeholder="http://192.168.1.10:32400"
        value={url}
        onValueChange={setUrl}
      />
      <Input
        type="password"
        size="sm"
        label="Token"
        autoComplete="off"
        description={tokenSet ? "A token is saved. Leave empty to keep it." : "Your X-Plex-Token."}
        placeholder={tokenSet ? "Saved token (hidden)" : ""}
        value={token}
        onValueChange={setToken}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button color="primary" size="sm" isLoading={saving} isDisabled={!url.trim()} onPress={handleSave}>
          Save
        </Button>
        <Button size="sm" variant="flat" isLoading={testing} isDisabled={!url.trim()} onPress={handleTest}>
          Test connection
        </Button>
        <NoticeLine notice={notice} />
      </div>
    </SettingsCard>
  );
}
