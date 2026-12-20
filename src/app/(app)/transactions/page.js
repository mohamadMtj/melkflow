"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ChevronDown,
  Handshake,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  ShieldAlert,
  Undo2,
  XCircle,
} from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import {
  RecordTransactionModal,
  ReverseTransactionModal,
} from "@/components/transactions/record-transaction-modal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form";
import { PageLoading } from "@/components/ui/loading-state";
import {
  TransactionPartyRoleBadge,
  TransactionStatusBadge,
} from "@/components/ui/status-badge";
import {
  DEAL_TYPES,
  DEAL_TYPE_OPTIONS,
  TRANSACTION_STATUS_OPTIONS,
} from "@/data/constants";
import { apiFetch } from "@/lib/api-client";
import { faNumber, formatJalaliDateTime, formatToman } from "@/lib/format";
import { useAppState } from "@/providers/app-provider";
import { useToast } from "@/providers/toast-provider";

const PAGE_SIZE = 20;

export default function TransactionsPage() {
  const { hasPerm } = useAppState();
  const { toast } = useToast();

  const canCreate = hasPerm("transactions.create");
  const canEdit = hasPerm("transactions.edit");
  const canCancel = hasPerm("transactions.cancel");
  const canReverse = hasPerm("transactions.reverse");

  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 1,
  });
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorState, setErrorState] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [dealTypeFilter, setDealTypeFilter] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState(null);
  const [reversingTx, setReversingTx] = useState(null);

  const loadTransactions = useCallback(
    async (page = 1, append = false) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setErrorState(null);

      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("pageSize", String(PAGE_SIZE));
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (dealTypeFilter !== "all") params.set("dealType", dealTypeFilter);

      const res = await apiFetch(`/api/transactions?${params.toString()}`);
      if (!res.ok) {
        setErrorState({ status: res.status, message: res.message });
        if (!append) setTransactions([]);
      } else {
        const nextItems = res.data?.items || [];
        setTransactions((prev) => (append ? [...prev, ...nextItems] : nextItems));
        setPagination(
          res.data?.pagination || {
            page,
            pageSize: PAGE_SIZE,
            total: nextItems.length,
            totalPages: 1,
          },
        );
      }

      setLoading(false);
      setLoadingMore(false);
    },
    [dealTypeFilter, statusFilter],
  );

  useEffect(() => {
    queueMicrotask(() => {
      loadTransactions(1, false);
    });
  }, [loadTransactions]);

  async function handleCancelPending(tx) {
    if (busyId) return;
    setBusyId(tx.id);
    try {
      const res = await apiFetch(`/api/transactions/${tx.id}`, { method: "DELETE" });
      if (!res.ok) {
        toast({ title: "لغو معامله ممکن نشد", description: res.message, tone: "error" });
        return;
      }
      toast({ title: "معامله در جریان لغو شد", tone: "success" });
      loadTransactions(1, false);
    } finally {
      setBusyId(null);
    }
  }

  if (errorState?.status === 403) {
    return (
      <EmptyState
        icon={ShieldAlert}
        title="دسترسی به بخش معاملات مجاز نیست"
        description={errorState.message}
        action={
          <Button href="/dashboard" variant="secondary">
            بازگشت به داشبورد
          </Button>
        }
      />
    );
  }

  const remaining = Math.max(0, pagination.total - transactions.length);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="مدیریت قراردادها و معاملات"
        title="معاملات ملکی"
        description="ثبت معاملات فروش و اجاره چندطرفه با قفل امنیتی معاملات نهایی‌شده و گردش‌کار برگشت رسمی."
        actions={
          canCreate ? (
            <Button
              icon={Plus}
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
            >
              ثبت معامله جدید
            </Button>
          ) : null
        }
      />

      <Card className="p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 md:max-w-lg">
          <Select
            aria-label="وضعیت معامله"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            options={[
              { value: "all", label: "همه وضعیت‌ها" },
              ...TRANSACTION_STATUS_OPTIONS.map((o) => ({ value: o.value, label: o.label })),
            ]}
          />
          <Select
            aria-label="نوع معامله"
            value={dealTypeFilter}
            onChange={(e) => setDealTypeFilter(e.target.value)}
            options={[{ value: "all", label: "همه انواع معامله" }, ...DEAL_TYPE_OPTIONS]}
          />
        </div>
      </Card>

      {loading ? (
        <PageLoading label="در حال دریافت معاملات..." />
      ) : errorState ? (
        <EmptyState
          icon={AlertCircle}
          title="دریافت معاملات ممکن نشد"
          description={errorState.message}
          action={
            <Button variant="secondary" icon={RefreshCw} onClick={() => loadTransactions(1, false)}>
              تلاش مجدد
            </Button>
          }
        />
      ) : transactions.length ? (
        <div className="space-y-4">
          {transactions.map((tx) => {
            const isPending = tx.status === "pending";
            const isCompleted = tx.status === "completed";
            const hasCommission = Object.prototype.hasOwnProperty.call(tx, "commissionAmount");
            const hasNotes = Object.prototype.hasOwnProperty.call(tx, "notes");
            return (
              <Card key={tx.id} className="p-5 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <TransactionStatusBadge
                        status={tx.status}
                        reversed={Boolean(tx.reversedAt)}
                      />
                      <Badge tone="navy">{DEAL_TYPES[tx.dealType]}</Badge>
                      {tx.contractRef ? (
                        <Badge tone="neutral">قرارداد: {tx.contractRef}</Badge>
                      ) : null}
                      {isCompleted ? (
                        <Badge tone="neutral">
                          <Lock className="size-3" aria-hidden="true" />
                          قفل‌شده
                        </Badge>
                      ) : null}
                    </div>
                    <Link
                      href={`/properties/${tx.propertyId}`}
                      className="block text-base font-bold text-ink hover:text-navy-700 hover:underline"
                    >
                      {tx.property?.code ? `${tx.property.code} · ` : ""}
                      {tx.property?.title || "ملک"}
                    </Link>
                    <p className="text-xs text-muted">
                      تاریخ: {formatJalaliDateTime(tx.transactionDate)} · مشاور مسئول:{" "}
                      {tx.agent?.name || "—"}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canEdit && isPending ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Pencil}
                        onClick={() => {
                          setEditingTx(tx);
                          setModalOpen(true);
                        }}
                      >
                        ویرایش
                      </Button>
                    ) : null}
                    {canCancel && isPending ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        icon={XCircle}
                        disabled={busyId === tx.id}
                        onClick={() => handleCancelPending(tx)}
                      >
                        لغو
                      </Button>
                    ) : null}
                    {canReverse && isCompleted ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        icon={Undo2}
                        onClick={() => setReversingTx(tx)}
                      >
                        برگشت معامله
                      </Button>
                    ) : null}
                  </div>
                </div>

                <div className="grid gap-3 rounded-2xl border border-line bg-ivory-25 p-3.5 text-xs sm:grid-cols-3">
                  {tx.dealType === "sale" ? (
                    <div>
                      <span className="text-muted">مبلغ نهایی فروش:</span>
                      <p className="mt-0.5 text-sm font-bold text-ink">
                        {formatToman(tx.finalPrice, { compact: false })}
                      </p>
                    </div>
                  ) : (
                    <>
                      <div>
                        <span className="text-muted">ودیعه نهایی:</span>
                        <p className="mt-0.5 text-sm font-bold text-ink">
                          {formatToman(tx.finalDeposit, { compact: false })}
                        </p>
                      </div>
                      <div>
                        <span className="text-muted">اجاره ماهانه نهایی:</span>
                        <p className="mt-0.5 text-sm font-bold text-ink">
                          {formatToman(tx.finalMonthlyRent, { compact: false })}
                        </p>
                      </div>
                    </>
                  )}
                  {hasCommission ? (
                    <div>
                      <span className="inline-flex items-center gap-1 text-amber-800">
                        <Lock className="size-3" aria-hidden="true" />
                        کمیسیون (محرمانه):
                      </span>
                      <p className="mt-0.5 text-sm font-bold text-amber-950">
                        {formatToman(tx.commissionAmount, { compact: false })}
                      </p>
                    </div>
                  ) : null}
                </div>

                {hasNotes && tx.notes ? (
                  <p className="rounded-xl border border-amber-300 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-950">
                    <Lock className="me-1 inline size-3 text-amber-700" aria-hidden="true" />
                    <strong>یادداشت محرمانه:</strong> {tx.notes}
                  </p>
                ) : null}

                {tx.reversalReason ? (
                  <p className="rounded-xl border border-danger-line bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
                    <strong>دلیل برگشت:</strong> {tx.reversalReason}
                  </p>
                ) : null}

                <div className="flex flex-wrap items-center gap-2">
                  {(tx.parties || []).map((party) => (
                    <div
                      key={party.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-xs"
                    >
                      <TransactionPartyRoleBadge role={party.role} />
                      {party.customer?.name ? (
                        <Link
                          href={`/customers/${party.customerId}`}
                          className="font-bold text-ink hover:text-navy-700 hover:underline"
                        >
                          {party.customer.name}
                        </Link>
                      ) : (
                        <span className="text-muted">شخص</span>
                      )}
                      {party.sharePercent ? (
                        <span className="text-muted">({faNumber(party.sharePercent)}٪)</span>
                      ) : null}
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}

          {remaining > 0 ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="secondary"
                icon={ChevronDown}
                disabled={loadingMore}
                onClick={() => loadTransactions(pagination.page + 1, true)}
              >
                {loadingMore
                  ? "در حال بارگذاری..."
                  : `نمایش ${faNumber(Math.min(PAGE_SIZE, remaining))} معامله بیشتر`}
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <EmptyState
          icon={Handshake}
          title="معامله‌ای با این فیلترها پیدا نشد"
          description="با ثبت معامله فروش یا اجاره، تاریخچه قرارداد و طرفین در این صفحه نگهداری می‌شود."
          action={
            canCreate ? (
              <Button
                icon={Plus}
                onClick={() => {
                  setEditingTx(null);
                  setModalOpen(true);
                }}
              >
                ثبت اولین معامله
              </Button>
            ) : null
          }
        />
      )}

      <RecordTransactionModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        transaction={editingTx}
        onSaved={() => loadTransactions(1, false)}
      />

      <ReverseTransactionModal
        open={Boolean(reversingTx)}
        onClose={() => setReversingTx(null)}
        transaction={reversingTx}
        onReversed={() => loadTransactions(1, false)}
      />
    </div>
  );
}
