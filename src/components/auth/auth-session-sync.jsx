"use client";

import { useEffect } from "react";
import { useAppState } from "@/providers/app-provider";

export function AuthSessionSync({ initialAuth }) {
  const { syncAuthSession } = useAppState();

  useEffect(() => {
    syncAuthSession(initialAuth);
  }, [initialAuth, syncAuthSession]);

  return null;
}
