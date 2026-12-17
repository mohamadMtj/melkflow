"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Ban,
  Check,
  Copy,
  Link2,
  Mail,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  UsersRound,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { MemberPermissionsModal } from "@/components/team/member-permissions-modal";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import { Modal } from "@/components/ui/modal";
import { TeamMemberStatusBadge, TeamRoleBadge } from "@/components/ui/status-badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { TEAM_ROLE_OPTIONS } from "@/data/constants";
import { faNumber, formatPhone, formatRelativeTime } from "@/lib/format";
import { copyText } from "@/lib/share";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const PRESET_BADGE_LABELS = {
  restricted: "محدود",
  standard: "استاندارد",
  full: "کامل",
  custom: "سفارشی",
};

export default function TeamPage() {
  const { authorization, currentUser } = useAppState();
  const { toast } = useToast();

  const [members, setMembers] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busyMemberId, setBusyMemberId] = useState(null);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteTitle, setInviteTitle] = useState("");
  const [inviteRole, setInviteRole] = useState("agent");
  const [invitePreset, setInvitePreset] = useState("standard");
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [inviteError, setInviteError] = useState("");

  const [generatedLinkInfo, setGeneratedLinkInfo] = useState(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const [permissionsTarget, setPermissionsTarget] = useState(null);

  const isOwner = authorization?.role === "owner";
  const actorPerms = new Set(authorization?.permissions || []);
  const canInvite = isOwner || actorPerms.has("team.invite");
  const canEditRole = isOwner || actorPerms.has("team.edit");
  const canSuspend = isOwner || actorPerms.has("team.suspend");
  const canManagePermissions = isOwner || actorPerms.has("team.permissions.manage");

  const loadTeamData = useCallback(async () => {
    setLoadError("");
    setLoading(true);
    try {
      const [teamRes, catalogRes] = await Promise.all([
        fetch("/api/team", { credentials: "same-origin", cache: "no-store" }),
        fetch("/api/permissions/catalog", { credentials: "same-origin", cache: "no-store" }),
      ]);

      const teamPayload = await teamRes.json().catch(() => ({}));
      if (!teamRes.ok) {
        setLoadError(teamPayload?.error?.message || "دریافت فهرست اعضای تیم ممکن نشد.");
        setMembers([]);
        return;
      }

      setMembers(teamPayload.members || []);

      if (catalogRes.ok) {
        const catalogPayload = await catalogRes.json().catch(() => null);
        setCatalog(catalogPayload);
      }
    } catch {
      setLoadError("ارتباط با سرور برقرار نشد.");
      setMembers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      loadTeamData();
    });
  }, [loadTeamData]);

  function openGeneratedLinkModal(invitePath, targetEmail, modeLabel) {
    const fullUrl =
      typeof window !== "undefined" ? `${window.location.origin}${invitePath}` : invitePath;
    setCopiedLink(false);
    setGeneratedLinkInfo({
      url: fullUrl,
      email: targetEmail,
      modeLabel,
    });
  }

  function closeGeneratedLinkModal() {
    setGeneratedLinkInfo(null);
    setCopiedLink(false);
  }

  async function handleCopyInviteLink() {
    if (!generatedLinkInfo?.url) return;
    const ok = await copyText(generatedLinkInfo.url);
    if (ok) {
      setCopiedLink(true);
      toast({
        title: "لینک دعوت کپی شد",
        description: "می‌توانید لینک را در اختیار همکار خود قرار دهید.",
        tone: "success",
      });
    } else {
      toast({
        title: "کپی خودکار ممکن نشد",
        description: "لطفاً لینک را به‌صورت دستی انتخاب و کپی کنید.",
        tone: "error",
      });
    }
  }

  async function handleInviteSubmit(event) {
    event.preventDefault();
    if (inviteSubmitting || !inviteEmail.trim()) return;
    setInviteError("");
    setInviteSubmitting(true);

    try {
      const response = await fetch("/api/team/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: inviteEmail.trim(),
          title: inviteTitle.trim() || undefined,
          role: inviteRole,
          preset: canManagePermissions ? invitePreset : "restricted",
        }),
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        setInviteError(payload?.error?.message || "ارسال دعوت‌نامه با خطا مواجه شد.");
        return;
      }

      setInviteOpen(false);
      setInviteEmail("");
      setInviteTitle("");
      setInviteRole("agent");
      setInvitePreset(canManagePermissions ? "standard" : "restricted");
      toast({
        title: "دعوت‌نامه ایجاد شد",
        description: "لینک اختصاصی پذیرش دعوت آماده کپی است.",
        tone: "success",
      });
      if (payload.invitePath) {
        openGeneratedLinkModal(
          payload.invitePath,
          payload?.member?.invitedEmail || inviteEmail.trim(),
          "لینک دعوت عضو جدید",
        );
      }
      await loadTeamData();
    } catch {
      setInviteError("ارتباط با سرور برقرار نشد.");
    } finally {
      setInviteSubmitting(false);
    }
  }

  async function handleRoleChange(member, nextRole) {
    if (busyMemberId) return;
    setBusyMemberId(member.id);
    try {
      const response = await fetch(`/api/team/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ role: nextRole }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: "تغییر نقش انجام نشد",
          description: payload?.error?.message || "خطا در تغییر نقش عضو.",
          tone: "error",
        });
        return;
      }
      toast({
        title: "نقش عضو تغییر یافت",
        description: "توجه: تغییر نقش، مجوزها و محدوده داده را تغییر نمی‌دهد.",
        tone: "success",
      });
      await loadTeamData();
    } catch {
      toast({ title: "خطا در ارتباط با سرور", tone: "error" });
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleToggleSuspend(member) {
    if (busyMemberId) return;
    const nextStatus = member.status === "suspended" ? "active" : "suspended";
    setBusyMemberId(member.id);
    try {
      const response = await fetch(`/api/team/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: "تغییر وضعیت انجام نشد",
          description: payload?.error?.message || "خطا در تغییر وضعیت عضو.",
          tone: "error",
        });
        return;
      }
      toast({
        title: nextStatus === "suspended" ? "حساب عضو معلق شد" : "حساب عضو فعال شد",
        tone: "info",
      });
      await loadTeamData();
    } catch {
      toast({ title: "خطا در ارتباط با سرور", tone: "error" });
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleResendInvite(member) {
    if (busyMemberId) return;
    setBusyMemberId(member.id);
    try {
      const response = await fetch(`/api/team/${member.id}/resend`, {
        method: "POST",
        credentials: "same-origin",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: "تمدید دعوت انجام نشد",
          description: payload?.error?.message || "خطا در تمدید دعوت‌نامه.",
          tone: "error",
        });
        return;
      }
      toast({
        title: "لینک دعوت جدید صادر شد",
        description: "لینک قبلی بی‌اعتبار شد.",
        tone: "success",
      });
      if (payload.invitePath) {
        openGeneratedLinkModal(payload.invitePath, member.email, "لینک دعوت تمدیدشده");
      }
      await loadTeamData();
    } catch {
      toast({ title: "خطا در ارتباط با سرور", tone: "error" });
    } finally {
      setBusyMemberId(null);
    }
  }

  async function handleRevokeInvite(member) {
    if (busyMemberId) return;
    setBusyMemberId(member.id);
    try {
      const response = await fetch(`/api/team/${member.id}/revoke`, {
        method: "POST",
        credentials: "same-origin",
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast({
          title: "لغو دعوت انجام نشد",
          description: payload?.error?.message || "خطا در لغو دعوت‌نامه.",
          tone: "error",
        });
        return;
      }
      toast({
        title: "دعوت‌نامه باطل شد",
        tone: "info",
      });
      await loadTeamData();
    } catch {
      toast({ title: "خطا در ارتباط با سرور", tone: "error" });
    } finally {
      setBusyMemberId(null);
    }
  }

  const activeCount = members.filter((m) => m.status === "active").length;
  const invitedCount = members.filter(
    (m) => m.status === "invited" && !m.isInviteRevoked && !m.isInviteExpired,
  ).length;

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="مدیریت تیم و دسترسی‌ها"
        title="اعضای فضای کاری"
        description={
          loading
            ? "در حال بارگذاری اعضای فضای کاری..."
            : `${faNumber(activeCount)} عضو فعال و ${faNumber(invitedCount)} دعوت در انتظار پذیرش در دفتر شما ثبت شده‌اند.`
        }
        actions={
          canInvite ? (
            <Button
              icon={UserPlus}
              onClick={() => {
                setInviteError("");
                setInvitePreset(canManagePermissions ? "standard" : "restricted");
                setInviteOpen(true);
              }}
            >
              دعوت عضو جدید
            </Button>
          ) : null
        }
      />

      {loading ? (
        <PageLoading label="در حال دریافت فهرست اعضای تیم..." />
      ) : loadError ? (
        <EmptyState
          icon={AlertCircle}
          title="خطا در دریافت اطلاعات تیم"
          description={loadError}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={loadTeamData}>
              تلاش مجدد
            </Button>
          }
        />
      ) : members.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="عضوی در این فضای کاری یافت نشد"
          description="می‌توانید همکاران خود را با ایمیل اختصاصی به این فضای کاری دعوت کنید."
          action={
            canInvite ? (
              <Button icon={UserPlus} onClick={() => setInviteOpen(true)}>
                دعوت اولین همکار
              </Button>
            ) : null
          }
        />
      ) : (
        <Card className="min-w-0 overflow-hidden">
          <Table caption="فهرست اعضای تیم">
            <THead>
              <TR>
                <TH>عضو تیم</TH>
                <TH>تماس</TH>
                <TH>نقش</TH>
                <TH>سطح دسترسی</TH>
                <TH>وضعیت</TH>
                <TH>آخرین فعالیت</TH>
                <TH className="text-end">عملیات</TH>
              </TR>
            </THead>
            <TBody>
              {members.map((member) => {
                const isMemberOwner = member.role === "owner";
                const isSelf = currentUser?.id === member.id;
                const isBusy = busyMemberId === member.id;

                return (
                  <TR key={member.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <Avatar name={member.name} size="sm" />
                        <div>
                          <p className="font-bold text-ink">
                            {member.name}
                            {isSelf ? (
                              <span className="ms-1.5 text-[10px] font-medium text-muted">
                                (شما)
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-muted">{member.title || "—"}</p>
                        </div>
                      </div>
                    </TD>
                    <TD>
                      <div className="space-y-0.5 text-xs">
                        <p dir="ltr" className="text-end font-medium text-ink-soft sm:text-start">
                          {member.email}
                        </p>
                        {member.phone ? (
                          <p dir="ltr" className="text-end text-muted sm:text-start">
                            {formatPhone(member.phone)}
                          </p>
                        ) : null}
                      </div>
                    </TD>
                    <TD>
                      {isMemberOwner || !canEditRole || isSelf ? (
                        <TeamRoleBadge role={member.role} />
                      ) : (
                        <Select
                          aria-label={`تغییر نقش ${member.name}`}
                          value={member.role}
                          disabled={isBusy}
                          onChange={(event) => handleRoleChange(member, event.target.value)}
                          options={TEAM_ROLE_OPTIONS.filter((o) => o.value !== "owner").map(
                            (o) => ({
                              value: o.value,
                              label: o.label,
                            }),
                          )}
                          className="h-9 min-w-[110px] text-xs"
                        />
                      )}
                    </TD>
                    <TD>
                      {isMemberOwner ? (
                        <Badge tone="navy">
                          <ShieldCheck className="size-3" aria-hidden="true" />
                          کامل (مالک)
                        </Badge>
                      ) : (
                        <Badge tone={member.permissionPreset === "custom" ? "warning" : "neutral"}>
                          {PRESET_BADGE_LABELS[member.permissionPreset] || "سفارشی"}
                        </Badge>
                      )}
                    </TD>
                    <TD>
                      {member.status === "invited" ? (
                        member.isInviteRevoked ? (
                          <Badge tone="danger" dot>
                            لغوشده
                          </Badge>
                        ) : member.isInviteExpired ? (
                          <Badge tone="warning" dot>
                            منقضی‌شده
                          </Badge>
                        ) : (
                          <TeamMemberStatusBadge status="invited" />
                        )
                      ) : (
                        <TeamMemberStatusBadge status={member.status} />
                      )}
                    </TD>
                    <TD className="text-xs text-muted">
                      {member.lastActiveAt
                        ? formatRelativeTime(member.lastActiveAt)
                        : member.invitedAt
                          ? `دعوت ${formatRelativeTime(member.invitedAt)}`
                          : "—"}
                    </TD>
                    <TD>
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {!isMemberOwner && canManagePermissions && !isSelf && catalog ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            icon={SlidersHorizontal}
                            disabled={isBusy}
                            onClick={() => setPermissionsTarget(member)}
                          >
                            دسترسی‌ها
                          </Button>
                        ) : null}

                        {member.status === "invited" && canInvite ? (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              icon={RefreshCw}
                              disabled={isBusy}
                              onClick={() => handleResendInvite(member)}
                            >
                              تمدید لینک
                            </Button>
                            {!member.isInviteRevoked ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                icon={Ban}
                                disabled={isBusy}
                                onClick={() => handleRevokeInvite(member)}
                              >
                                لغو
                              </Button>
                            ) : null}
                          </>
                        ) : !isMemberOwner && canSuspend && !isSelf ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={isBusy}
                            onClick={() => handleToggleSuspend(member)}
                          >
                            {member.status === "suspended" ? "فعال‌سازی" : "تعلیق"}
                          </Button>
                        ) : null}
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </Card>
      )}

      <Modal
        open={inviteOpen}
        onClose={() => !inviteSubmitting && setInviteOpen(false)}
        title="دعوت عضو جدید به تیم"
        description="لینک اختصاصی پذیرش دعوت صادر می‌شود و همکار با ایمیل و رمز عبور مستقل وارد خواهد شد."
        size="sm"
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          {inviteError ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-2xl border border-danger-line bg-danger-soft p-3 text-xs leading-6 text-danger"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <span>{inviteError}</span>
            </div>
          ) : null}

          <Input
            label="ایمیل همکار"
            type="email"
            icon={Mail}
            required
            dir="ltr"
            value={inviteEmail}
            onChange={(event) => setInviteEmail(event.target.value)}
            placeholder="colleague@example.com"
          />
          <Input
            label="عنوان شغلی"
            optional
            value={inviteTitle}
            onChange={(event) => setInviteTitle(event.target.value)}
            placeholder="مثلاً مشاور فروش منطقه ۲"
          />
          <Select
            label="نقش سازمانی"
            value={inviteRole}
            onChange={(event) => setInviteRole(event.target.value)}
            options={TEAM_ROLE_OPTIONS.filter((o) => o.value !== "owner").map((o) => ({
              value: o.value,
              label: o.label,
            }))}
          />
          <Select
            label="پیش‌تنظیم دسترسی اولیه"
            value={invitePreset}
            disabled={!canManagePermissions}
            hint={
              canManagePermissions
                ? "پس از دعوت می‌توانید مجوزها و محدوده داده را به‌صورت دقیق‌تر تنظیم کنید."
                : "بدون مجوز مدیریت دسترسی، پیش‌تنظیم پایه با اختیارات شما تطبیق داده می‌شود."
            }
            onChange={(event) => setInvitePreset(event.target.value)}
            options={[
              { value: "restricted", label: "دسترسی محدود (فقط موارد خودم)" },
              { value: "standard", label: "دسترسی استاندارد" },
              { value: "full", label: "دسترسی کامل عملیاتی" },
            ]}
          />
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button
              variant="secondary"
              onClick={() => setInviteOpen(false)}
              disabled={inviteSubmitting}
            >
              انصراف
            </Button>
            <Button type="submit" loading={inviteSubmitting}>
              ایجاد دعوت‌نامه
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(generatedLinkInfo)}
        onClose={closeGeneratedLinkModal}
        title={generatedLinkInfo?.modeLabel || "لینک دعوت آماده ارسال"}
        description={
          generatedLinkInfo?.email
            ? `این لینک اختصاصی برای ${generatedLinkInfo.email} صادر شده و ۷ روز اعتبار دارد.`
            : undefined
        }
        size="md"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-6 text-amber-900">
            به دلایل امنیتی، این لینک فقط همین یک‌بار نمایش داده می‌شود و پس از بستن این پنجره یا
            بارگذاری مجدد صفحه قابل بازیابی نخواهد بود (در صورت نیاز می‌توانید لینک جدیدی تمدید کنید).
          </div>

          <div className="flex items-center gap-2 rounded-control border border-line-strong bg-ivory-25 p-2.5">
            <Link2 className="size-4 shrink-0 text-muted" aria-hidden="true" />
            <input
              type="text"
              readOnly
              dir="ltr"
              value={generatedLinkInfo?.url || ""}
              aria-label="لینک پذیرش دعوت"
              className="w-full bg-transparent text-xs font-medium text-ink focus:outline-none"
              onFocus={(event) => event.target.select()}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={closeGeneratedLinkModal}>
              بستن
            </Button>
            <Button
              icon={copiedLink ? Check : Copy}
              onClick={handleCopyInviteLink}
              variant={copiedLink ? "accent" : "primary"}
            >
              {copiedLink ? "کپی شد" : "کپی لینک دعوت"}
            </Button>
          </div>
        </div>
      </Modal>

      {permissionsTarget ? (
        <MemberPermissionsModal
          open={Boolean(permissionsTarget)}
          onClose={() => setPermissionsTarget(null)}
          member={permissionsTarget}
          catalog={catalog}
          actorAuthorization={authorization}
          onUpdated={loadTeamData}
        />
      ) : null}
    </div>
  );
}
