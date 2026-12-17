"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createInitialData, DEMO_DATA_VERSION, DEMO_STORAGE_KEY } from "@/data";
import { PROPERTY_STATUS_META, TEAM_ROLE_META } from "@/data/constants";
import { addDaysToToday, nowIso } from "@/lib/dates";

const AppStateContext = createContext(null);

function createId(prefix) {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function createActivity({ type, title, description, actorId, targetType, targetId }) {
  return {
    id: createId("a"),
    type,
    title,
    description,
    at: nowIso(),
    actorId,
    targetType,
    targetId,
  };
}

function nextPropertyCode(properties) {
  const numbers = properties
    .map((property) => Number.parseInt(String(property.code || "").replace(/\D/g, ""), 10))
    .filter(Number.isFinite);
  const next = (numbers.length ? Math.max(...numbers) : 1053) + 1;
  return `MF-${String(next).padStart(4, "0")}`;
}

function withActivity(data, activity) {
  return {
    ...data,
    activities: [activity, ...(data.activities || [])].slice(0, 40),
  };
}

export function AppProvider({ children }) {
  const [data, setData] = useState(createInitialData);
  const [hydrated, setHydrated] = useState(false);
  const [authSession, setAuthSession] = useState(null);

  const syncAuthSession = useCallback((nextAuth) => {
    setAuthSession(nextAuth || null);
  }, []);

  const clearAuthSession = useCallback(() => {
    setAuthSession(null);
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
        return null;
      }
      const payload = await response.json();
      setAuthSession(payload);
      return payload;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      try {
        const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.version === DEMO_DATA_VERSION && parsed?.data) {
            const fallback = createInitialData();
            setData({
              ...fallback,
              ...parsed.data,
              preferences: {
                ...fallback.preferences,
                ...(parsed.data.preferences || {}),
              },
            });
          }
        }
      } catch {
        // Corrupt or unavailable demo storage is ignored; the in-memory sample remains usable.
      } finally {
        setHydrated(true);
      }
    });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        DEMO_STORAGE_KEY,
        JSON.stringify({ version: DEMO_DATA_VERSION, data }),
      );
    } catch {
      // Private browsing or a full quota should not break the demo workspace.
    }
  }, [data, hydrated]);

  const currentUser = useMemo(() => {
    if (authSession?.user) {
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
    }
    return data.team.find((member) => member.id === data.currentUserId) || data.team[0] || null;
  }, [authSession, data.currentUserId, data.team]);

  const workspace = useMemo(
    () => authSession?.workspace || data.workspace,
    [authSession?.workspace, data.workspace],
  );

  const addProperty = useCallback(
    (input) => {
      const now = nowIso();
      const property = {
        id: createId("p"),
        code: nextPropertyCode(data.properties),
        title: input.title,
        description: input.description || "",
        dealType: input.dealType,
        propertyType: input.propertyType,
        status: input.status || data.preferences.defaultPropertyStatus || "active",
        city: input.city || "تهران",
        district: input.district,
        address: input.address || "",
        area: Number(input.area) || 0,
        landArea: input.landArea ?? null,
        bedrooms: Number(input.bedrooms) || 0,
        bathrooms: Number(input.bathrooms) || 0,
        yearBuilt: input.yearBuilt ? Number(input.yearBuilt) : null,
        floor: input.floor !== "" && input.floor !== null && input.floor !== undefined
          ? Number(input.floor)
          : null,
        totalFloors: input.totalFloors ? Number(input.totalFloors) : null,
        parking: Number(input.parking) || 0,
        hasElevator: Boolean(input.hasElevator),
        hasStorage: Boolean(input.hasStorage),
        price: input.dealType === "sale" ? Number(input.price) || 0 : null,
        deposit: input.dealType === "rent" ? Number(input.deposit) || 0 : null,
        monthlyRent: input.dealType === "rent" ? Number(input.monthlyRent) || 0 : null,
        amenities: input.amenities || [],
        images:
          input.images && input.images.length
            ? input.images
            : ["/images/property-2.jpg"],
        agentId: input.agentId || data.currentUserId,
        createdAt: now,
        views: 0,
        inquiries: 0,
      };

      const activity = createActivity({
        type: "property",
        title: "فایل جدید ثبت شد",
        description: `${property.title} به فهرست فایل‌ها اضافه شد.`,
        actorId: data.currentUserId,
        targetType: "property",
        targetId: property.id,
      });

      setData((previous) =>
        withActivity({ ...previous, properties: [property, ...previous.properties] }, activity),
      );
      return property;
    },
    [data.currentUserId, data.preferences.defaultPropertyStatus, data.properties],
  );

  const updateProperty = useCallback(
    (id, patch) => {
      const existing = data.properties.find((property) => property.id === id);
      if (!existing) return null;

      const updated = {
        ...existing,
        ...patch,
        id: existing.id,
        code: existing.code,
        createdAt: existing.createdAt,
        views: existing.views,
        inquiries: existing.inquiries,
      };
      const activity = createActivity({
        type: "property",
        title: "فایل ویرایش شد",
        description: `اطلاعات «${existing.title}» به‌روزرسانی شد.`,
        actorId: data.currentUserId,
        targetType: "property",
        targetId: existing.id,
      });

      setData((previous) =>
        withActivity(
          {
            ...previous,
            properties: previous.properties.map((property) =>
              property.id === id ? updated : property,
            ),
          },
          activity,
        ),
      );
      return updated;
    },
    [data.currentUserId, data.properties],
  );

  const setPropertyStatus = useCallback(
    (id, status) => {
      const existing = data.properties.find((property) => property.id === id);
      if (!existing || existing.status === status) return false;

      const activity = createActivity({
        type: "property",
        title: "وضعیت فایل تغییر کرد",
        description: `«${existing.title}» از ${
          PROPERTY_STATUS_META[existing.status]?.label || existing.status
        } به ${PROPERTY_STATUS_META[status]?.label || status} تغییر یافت.`,
        actorId: data.currentUserId,
        targetType: "property",
        targetId: existing.id,
      });

      setData((previous) =>
        withActivity(
          {
            ...previous,
            properties: previous.properties.map((property) =>
              property.id === id ? { ...property, status } : property,
            ),
          },
          activity,
        ),
      );
      return true;
    },
    [data.currentUserId, data.properties],
  );

  const addCustomer = useCallback(
    (input) => {
      const now = nowIso();
      const customer = {
        id: createId("c"),
        name: input.name,
        phone: input.phone,
        email: input.email || "",
        status: input.status || "active",
        priority: input.priority || "medium",
        source: input.source || "ثبت دستی",
        agentId: input.agentId || data.currentUserId,
        createdAt: now,
        lastContact: now,
        tags: input.tags || [],
        requirements: {
          dealType: input.requirements.dealType,
          propertyType: input.requirements.propertyType,
          budgetMax: input.requirements.budgetMax
            ? Number(input.requirements.budgetMax)
            : null,
          depositMax: input.requirements.depositMax
            ? Number(input.requirements.depositMax)
            : null,
          monthlyRentMax: input.requirements.monthlyRentMax
            ? Number(input.requirements.monthlyRentMax)
            : null,
          locations: input.requirements.locations || [],
          minArea: Number(input.requirements.minArea) || 0,
          minBedrooms: Number(input.requirements.minBedrooms) || 0,
          mustHave: input.requirements.mustHave || [],
          note: input.requirements.note || "",
        },
        interactions: [],
        notes: input.notes || "",
      };

      const activity = createActivity({
        type: "customer",
        title: "مشتری جدید اضافه شد",
        description: `${customer.name} به فهرست مشتریان اضافه شد.`,
        actorId: data.currentUserId,
        targetType: "customer",
        targetId: customer.id,
      });

      setData((previous) =>
        withActivity({ ...previous, customers: [customer, ...previous.customers] }, activity),
      );
      return customer;
    },
    [data.currentUserId],
  );

  const addInteraction = useCallback(
    (customerId, input) => {
      const existing = data.customers.find((customer) => customer.id === customerId);
      if (!existing) return null;

      const now = nowIso();
      const interaction = {
        id: createId("i"),
        type: input.type || "note",
        title: input.title,
        note: input.note || "",
        at: now,
        by: data.currentUserId,
        propertyId: input.propertyId || null,
      };

      const activity = createActivity({
        type: "interaction",
        title: "تعامل جدید ثبت شد",
        description: `«${interaction.title}» برای ${existing.name} ثبت شد.`,
        actorId: data.currentUserId,
        targetType: "customer",
        targetId: existing.id,
      });

      setData((previous) =>
        withActivity(
          {
            ...previous,
            customers: previous.customers.map((customer) =>
              customer.id === customerId
                ? {
                    ...customer,
                    lastContact: now,
                    interactions: [interaction, ...(customer.interactions || [])],
                  }
                : customer,
            ),
          },
          activity,
        ),
      );
      return interaction;
    },
    [data.currentUserId, data.customers],
  );

  const proposeProperty = useCallback(
    (customerId, propertyId) => {
      const customer = data.customers.find((item) => item.id === customerId);
      const property = data.properties.find((item) => item.id === propertyId);
      if (!customer || !property) return { ok: false, reason: "not_found" };

      const alreadyProposed = (customer.interactions || []).some(
        (interaction) =>
          interaction.type === "proposal" && interaction.propertyId === propertyId,
      );
      if (alreadyProposed) return { ok: false, reason: "already_proposed" };

      const interaction = addInteraction(customerId, {
        type: "proposal",
        title: "پیشنهاد ملک به مشتری",
        note: `${property.title} به‌عنوان گزینه مناسب به مشتری پیشنهاد شد.`,
        propertyId,
      });
      return interaction ? { ok: true, interaction } : { ok: false, reason: "failed" };
    },
    [addInteraction, data.customers, data.properties],
  );

  const addFollowUp = useCallback(
    (input) => {
      const now = nowIso();
      const followup = {
        id: createId("f"),
        title: input.title,
        customerId: input.customerId,
        propertyId: input.propertyId || null,
        dueDate: input.dueDate,
        dueTime: input.dueTime || "10:00",
        type: input.type || "call",
        priority: input.priority || "medium",
        status: "pending",
        note: input.note || "",
        assigneeId: input.assigneeId || data.currentUserId,
        createdAt: now,
        completedAt: null,
      };

      const customer = data.customers.find((item) => item.id === followup.customerId);
      const activity = createActivity({
        type: "followup",
        title: "پیگیری جدید ایجاد شد",
        description: `«${followup.title}» برای ${customer?.name || "مشتری"} ثبت شد.`,
        actorId: data.currentUserId,
        targetType: "followup",
        targetId: followup.id,
      });

      setData((previous) =>
        withActivity({ ...previous, followups: [followup, ...previous.followups] }, activity),
      );
      return followup;
    },
    [data.currentUserId, data.customers],
  );

  const completeFollowUp = useCallback(
    (id) => {
      const existing = data.followups.find((followup) => followup.id === id);
      if (!existing || existing.status === "done") return false;
      const now = nowIso();
      const activity = createActivity({
        type: "followup",
        title: "پیگیری انجام شد",
        description: `«${existing.title}» تکمیل شد.`,
        actorId: data.currentUserId,
        targetType: "followup",
        targetId: existing.id,
      });

      setData((previous) =>
        withActivity(
          {
            ...previous,
            followups: previous.followups.map((followup) =>
              followup.id === id
                ? { ...followup, status: "done", completedAt: now }
                : followup,
            ),
          },
          activity,
        ),
      );
      return true;
    },
    [data.currentUserId, data.followups],
  );

  const reopenFollowUp = useCallback(
    (id) => {
      const existing = data.followups.find((followup) => followup.id === id);
      if (!existing || existing.status !== "done") return false;
      const activity = createActivity({
        type: "followup",
        title: "پیگیری بازگشایی شد",
        description: `«${existing.title}» دوباره در فهرست پیگیری‌های باز قرار گرفت.`,
        actorId: data.currentUserId,
        targetType: "followup",
        targetId: existing.id,
      });

      setData((previous) =>
        withActivity(
          {
            ...previous,
            followups: previous.followups.map((followup) =>
              followup.id === id
                ? { ...followup, status: "pending", completedAt: null }
                : followup,
            ),
          },
          activity,
        ),
      );
      return true;
    },
    [data.currentUserId, data.followups],
  );

  const snoozeFollowUp = useCallback(
    (id, days = 2) => {
      const existing = data.followups.find((followup) => followup.id === id);
      if (!existing || existing.status === "done") return false;
      const nextDueDate = addDaysToToday(days);
      const activity = createActivity({
        type: "followup",
        title: "پیگیری به تعویق افتاد",
        description: `«${existing.title}» به ${nextDueDate} موکول شد.`,
        actorId: data.currentUserId,
        targetType: "followup",
        targetId: existing.id,
      });

      setData((previous) =>
        withActivity(
          {
            ...previous,
            followups: previous.followups.map((followup) =>
              followup.id === id ? { ...followup, dueDate: nextDueDate } : followup,
            ),
          },
          activity,
        ),
      );
      return true;
    },
    [data.currentUserId, data.followups],
  );

  const updateTeamMember = useCallback(
    (id, patch) => {
      const existing = data.team.find((member) => member.id === id);
      if (!existing) return false;
      if (existing.role === "owner" && patch.role && patch.role !== "owner") return false;

      const roleChanged = patch.role && patch.role !== existing.role;
      const activity = roleChanged
        ? createActivity({
            type: "team",
            title: "نقش عضو تیم تغییر کرد",
            description: `${existing.name} از ${
              TEAM_ROLE_META[existing.role]?.label || existing.role
            } به ${TEAM_ROLE_META[patch.role]?.label || patch.role} تغییر یافت.`,
            actorId: data.currentUserId,
            targetType: "team",
            targetId: existing.id,
          })
        : null;

      setData((previous) => {
        const next = {
          ...previous,
          team: previous.team.map((member) =>
            member.id === id ? { ...member, ...patch, role: patch.role || member.role } : member,
          ),
        };
        return activity ? withActivity(next, activity) : next;
      });
      return true;
    },
    [data.currentUserId, data.team],
  );

  const inviteMember = useCallback(
    (input) => {
      const now = nowIso();
      const member = {
        id: createId("u"),
        name: input.name || input.email.split("@")[0],
        email: input.email,
        phone: input.phone || "",
        role: input.role || "agent",
        status: "invited",
        title: TEAM_ROLE_META[input.role || "agent"]?.label || "مشاور",
        joinedAt: null,
        lastActive: null,
        invitedAt: now,
      };
      const activity = createActivity({
        type: "team",
        title: "دعوتنامه ارسال شد",
        description: `دعوت از ${member.name} با نقش ${
          TEAM_ROLE_META[member.role]?.label || member.role
        } ثبت شد.`,
        actorId: data.currentUserId,
        targetType: "team",
        targetId: member.id,
      });

      setData((previous) =>
        withActivity({ ...previous, team: [...previous.team, member] }, activity),
      );
      return member;
    },
    [data.currentUserId],
  );

  const resendInvite = useCallback(
    (id) => {
      const existing = data.team.find((member) => member.id === id);
      if (!existing || existing.status !== "invited") return false;
      const now = nowIso();
      const activity = createActivity({
        type: "team",
        title: "دعوتنامه دوباره ارسال شد",
        description: `دعوت ${existing.name} مجدداً آماده ارسال شد.`,
        actorId: data.currentUserId,
        targetType: "team",
        targetId: existing.id,
      });

      setData((previous) =>
        withActivity(
          {
            ...previous,
            team: previous.team.map((member) =>
              member.id === id ? { ...member, invitedAt: now } : member,
            ),
          },
          activity,
        ),
      );
      return true;
    },
    [data.currentUserId, data.team],
  );

  const updateWorkspace = useCallback(
    (patch) => {
      const activity = createActivity({
        type: "team",
        title: "تنظیمات فضای کاری به‌روزرسانی شد",
        description: "اطلاعات فضای کاری توسط مالک ویرایش شد.",
        actorId: data.currentUserId,
        targetType: "workspace",
        targetId: data.workspace.id,
      });
      setData((previous) =>
        withActivity(
          { ...previous, workspace: { ...previous.workspace, ...patch } },
          activity,
        ),
      );
    },
    [data.currentUserId, data.workspace.id],
  );

  const updateProfile = useCallback(
    (patch) => {
      setData((previous) => ({
        ...previous,
        team: previous.team.map((member) =>
          member.id === previous.currentUserId
            ? { ...member, name: patch.name ?? member.name, email: patch.email ?? member.email, phone: patch.phone ?? member.phone }
            : member,
        ),
      }));
    },
    [],
  );

  const updatePreferences = useCallback((patch) => {
    setData((previous) => ({
      ...previous,
      preferences: { ...previous.preferences, ...patch },
    }));
  }, []);

  const resetDemo = useCallback(() => {
    try {
      window.localStorage.removeItem(DEMO_STORAGE_KEY);
    } catch {
      // Ignore storage failures; resetting in-memory state still works.
    }
    setData(createInitialData());
  }, []);

  const value = useMemo(
    () => ({
      ...data,
      workspace,
      hydrated,
      currentUser,
      authSession,
      authorization: authSession?.authorization || null,
      isAuthenticated: Boolean(authSession?.user),
      syncAuthSession,
      refreshAuth,
      clearAuthSession,
      addProperty,
      updateProperty,
      setPropertyStatus,
      addCustomer,
      addInteraction,
      proposeProperty,
      addFollowUp,
      completeFollowUp,
      reopenFollowUp,
      snoozeFollowUp,
      updateTeamMember,
      inviteMember,
      resendInvite,
      updateWorkspace,
      updateProfile,
      updatePreferences,
      resetDemo,
    }),
    [
      addCustomer,
      addFollowUp,
      addInteraction,
      addProperty,
      authSession,
      clearAuthSession,
      completeFollowUp,
      currentUser,
      data,
      hydrated,
      inviteMember,
      proposeProperty,
      refreshAuth,
      reopenFollowUp,
      resendInvite,
      resetDemo,
      setPropertyStatus,
      snoozeFollowUp,
      syncAuthSession,
      updatePreferences,
      updateProfile,
      updateProperty,
      updateTeamMember,
      updateWorkspace,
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
