"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { TEAM_ROLE_META } from "@/data/constants";

const AppStateContext = createContext(null);

const EMPTY_FOLLOWUP_SUMMARY = {
  overdue: 0,
  today: 0,
  dueCount: 0,
  dueItems: [],
};

const EMPTY_LIST = [];

const DEFAULT_PREFERENCES = {
  defaultPropertyStatus: "active",
  pushFollowUpReminders: true,
  showDashboardFollowUps: true,
};

export function AppProvider({ children }) {
  const [authSession, setAuthSession] = useState(null);
  const [hydrated, setHydrated] = useState(false);
  const [followupSummary, setFollowupSummary] = useState(EMPTY_FOLLOWUP_SUMMARY);

  const syncAuthSession = useCallback((nextAuth) => {
    setAuthSession(nextAuth || null);
    setHydrated(true);
  }, []);

  const clearAuthSession = useCallback(() => {
    setAuthSession(null);
    setFollowupSummary(EMPTY_FOLLOWUP_SUMMARY);
  }, []);

  const syncWorkspace = useCallback((nextWorkspace) => {
    if (!nextWorkspace) return;
    setAuthSession((previous) =>
      previous ? { ...previous, workspace: { ...previous.workspace, ...nextWorkspace } } : previous,
    );
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        setAuthSession(null);
        setFollowupSummary(EMPTY_FOLLOWUP_SUMMARY);
        return null;
      }
      const payload = await response.json();
      setAuthSession(payload);
      return payload;
    } catch {
      return null;
    }
  }, []);

  const refreshFollowupSummary = useCallback(async () => {
    try {
      const response = await fetch("/api/follow-ups/summary", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!response.ok) {
        return null;
      }
      const payload = await response.json().catch(() => null);
      if (payload) {
        setFollowupSummary({
          overdue: Number(payload.overdue) || 0,
          today: Number(payload.today) || 0,
          dueCount: Number(payload.dueCount) || 0,
          dueItems: Array.isArray(payload.dueItems) ? payload.dueItems : [],
        });
      }
      return payload;
    } catch {
      return null;
    }
  }, []);

  const isAuthenticated = Boolean(authSession?.user);

  useEffect(() => {
    if (!isAuthenticated) {
      queueMicrotask(() => setHydrated(true));
      return;
    }
    queueMicrotask(() => {
      refreshFollowupSummary();
    });
  }, [isAuthenticated, authSession?.workspace?.id, refreshFollowupSummary]);

  const currentUser = useMemo(() => {
    if (!authSession?.user) return null;
    const role = authSession.authorization?.role || "agent";
    return {
      id: authSession.authorization?.memberId || authSession.user.id,
      userId: authSession.user.id,
      name: authSession.user.name,
      email: authSession.user.email,
      phone: authSession.user.phone || "",
      role,
      status: authSession.authorization?.status || "active",
      title:
        authSession.authorization?.title ||
        TEAM_ROLE_META[role]?.label ||
        "عضو تیم",
    };
  }, [authSession]);

  const workspace = useMemo(() => authSession?.workspace || null, [authSession?.workspace]);
  const authorization = authSession?.authorization || null;

  const preferences = useMemo(
    () => ({
      defaultPropertyStatus:
        workspace?.defaultPropertyStatus || DEFAULT_PREFERENCES.defaultPropertyStatus,
      pushFollowUpReminders:
        workspace?.pushFollowUpReminders ?? DEFAULT_PREFERENCES.pushFollowUpReminders,
      showDashboardFollowUps:
        workspace?.showDashboardFollowUps ?? DEFAULT_PREFERENCES.showDashboardFollowUps,
    }),
    [workspace],
  );

  const hasPerm = useCallback(
    (key) => {
      if (!authorization) return false;
      if (authorization.role === "owner") return true;
      return Array.isArray(authorization.permissions) && authorization.permissions.includes(key);
    },
    [authorization],
  );

  const getScope = useCallback(
    (resource) => {
      if (!authorization) return { viewScope: "own", manageScope: "own" };
      if (authorization.role === "owner") {
        return { viewScope: "workspace", manageScope: resource === "reports" ? null : "workspace" };
      }
      return authorization.scopes?.[resource] || { viewScope: "own", manageScope: "own" };
    },
    [authorization],
  );

  const value = useMemo(
    () => ({
      hydrated,
      workspace,
      preferences,
      currentUser,
      authSession,
      authorization,
      isAuthenticated,
      followupSummary,
      // Explicitly empty arrays: authenticated CRM pages never read mock/localStorage data.
      properties: EMPTY_LIST,
      customers: EMPTY_LIST,
      followups: EMPTY_LIST,
      team: EMPTY_LIST,
      activities: EMPTY_LIST,
      syncAuthSession,
      syncWorkspace,
      refreshAuth,
      refreshFollowupSummary,
      clearAuthSession,
      hasPerm,
      getScope,
    }),
    [
      authSession,
      authorization,
      clearAuthSession,
      currentUser,
      followupSummary,
      getScope,
      hasPerm,
      hydrated,
      isAuthenticated,
      preferences,
      refreshAuth,
      refreshFollowupSummary,
      syncAuthSession,
      syncWorkspace,
      workspace,
    ],
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const context = useContext(AppStateContext);
  if (!context) {
    throw new Error("useAppState must be used inside AppProvider");
  }
  return context;
}
