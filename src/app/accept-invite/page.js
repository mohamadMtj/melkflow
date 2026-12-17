import { Logo } from "@/components/brand/logo";
import { hashToken, normalizeEmail } from "@/lib/auth/crypto";
import { getAuthContext } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { AcceptInviteForm } from "./accept-invite-form";

export const dynamic = "force-dynamic";

export default async function AcceptInvitePage({ searchParams }) {
  const params = await searchParams;
  const token = typeof params?.token === "string" ? params.token : "";
  const context = await getAuthContext();

  let inviteState = "missing_token";
  let workspaceName = null;

  if (token) {
    const inviteTokenHash = hashToken(token);
    const now = new Date();
    const candidate = await prisma.workspaceMember.findUnique({
      where: { inviteTokenHash },
      select: {
        status: true,
        invitedEmail: true,
        inviteRevokedAt: true,
        inviteExpiresAt: true,
        workspace: { select: { name: true } },
      },
    });

    if (
      !candidate ||
      candidate.status !== "invited" ||
      candidate.inviteRevokedAt ||
      !candidate.inviteExpiresAt ||
      candidate.inviteExpiresAt <= now ||
      !candidate.invitedEmail
    ) {
      inviteState = "invalid_or_expired";
    } else {
      workspaceName = candidate.workspace?.name || null;
      const normalizedEmail = normalizeEmail(candidate.invitedEmail);
      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
        select: { id: true },
      });

      if (!existingUser) {
        inviteState = "new_user";
      } else if (!context?.user) {
        inviteState = "existing_user_needs_login";
      } else if (
        context.user.id !== existingUser.id ||
        normalizeEmail(context.user.email) !== normalizedEmail
      ) {
        inviteState = "existing_user_wrong_account";
      } else {
        inviteState = "existing_user_ready";
      }
    }
  }

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-4 py-10 sm:px-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <Logo tone="dark" href="/login" />
        </div>
        <AcceptInviteForm
          token={token}
          inviteState={inviteState}
          workspaceName={workspaceName}
          currentUserEmail={context?.user?.email || null}
        />
      </div>
    </div>
  );
}
