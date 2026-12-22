"use client";

import { Card, CardBody } from "@nextui-org/react";
import { ApiError } from "@/lib/api";

export interface Notice {
  type: "success" | "error";
  msg: string;
}

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.detail ?? err.message;
  return err instanceof Error ? err.message : "Something went wrong";
}

export function NoticeLine({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return (
    <p role="status" className={notice.type === "success" ? "text-sm text-green-400" : "text-sm text-red-400"}>
      {notice.msg}
    </p>
  );
}

export function SettingsCard({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="bg-zinc-900 border border-zinc-800">
      <CardBody className="p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-white">{title}</h2>
          {description && <p className="text-sm text-zinc-400 mt-1">{description}</p>}
        </div>
        {children}
      </CardBody>
    </Card>
  );
}
