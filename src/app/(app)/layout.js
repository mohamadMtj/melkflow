import { redirect } from "next/navigation";
import { AuthSessionSync } from "@/components/auth/auth-session-sync";
import { AppShell } from "@/components/layout/app-shell";
import { getActorAuthorizationSummary } from "@/lib/auth/authorize";
import { getAuthContext } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }) {
  const context = await getAuthContext();
  if (!context || !context.member || context.member.status !== "active") {
    redirect("/login");
  }

  const initialAuth = {
    user: {
      id: context.user.id,
      name: context.user.name,
      email: context.user.email,
      phone: context.user.phone || "",
    },
    workspace: context.workspace
      ? {
          id: context.workspace.id,
          name: context.workspace.name,
          city: context.workspace.city,
          phone: context.workspace.phone,
          address: context.workspace.address,
          defaultPropertyStatus: context.workspace.defaultPropertyStatus,
          pushFollowUpReminders: context.workspace.pushFollowUpReminders,
          showDashboardFollowUps: context.workspace.showDashboardFollowUps,
        }
      : null,
    authorization: {
      ...getActorAuthorizationSummary(context.member),
      title: context.member.title || null,
    },
  };

  return (
    <>
      <AuthSessionSync initialAuth={initialAuth} />
      <AppShell>{children}</AppShell>
    </>
  );
}
