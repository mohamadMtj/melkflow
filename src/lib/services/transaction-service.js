import { prisma } from "../db/prisma.js";
import { buildScopeWhere, hasPermission } from "../auth/permissions.js";
import {
  buildPaginationMeta,
  canViewCustomerContact,
  canViewTransactionPrivate,
  resolveAssignableMember,
  serializeTransaction,
  toBigIntOrNull,
} from "./crm-helpers.js";

const TRANSACTION_INCLUDE = {
  agent: {
    select: {
      id: true,
      title: true,
      role: true,
      status: true,
      user: { select: { name: true, phone: true } },
    },
  },
  property: {
    select: {
      id: true,
      code: true,
      title: true,
      dealType: true,
      propertyType: true,
      status: true,
      district: true,
      area: true,
      agentId: true,
    },
  },
  parties: {
    include: {
      customer: {
        select: { id: true, name: true, phone: true, agentId: true },
      },
    },
    orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
  },
};

function validateFinancialFields({ dealType, finalPrice, finalDeposit, finalMonthlyRent }) {
  if (dealType === "sale") {
    const price = toBigIntOrNull(finalPrice);
    if (price === null || price <= 0n) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_FINANCIALS",
        error: "برای معامله فروش، مبلغ نهایی فروش الزامی است.",
      };
    }
    return {
      ok: true,
      finalPrice: price,
      finalDeposit: null,
      finalMonthlyRent: null,
    };
  }

  const deposit = toBigIntOrNull(finalDeposit);
  const rent = toBigIntOrNull(finalMonthlyRent);
  if ((deposit === null || deposit <= 0n) && (rent === null || rent <= 0n)) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_FINANCIALS",
      error: "برای معامله اجاره، حداقل مبلغ ودیعه یا اجاره ماهانه الزامی است.",
    };
  }

  return {
    ok: true,
    finalPrice: null,
    finalDeposit: deposit,
    finalMonthlyRent: rent,
  };
}

export async function listTransactions({
  actor,
  filters = {},
  page = 1,
  pageSize = 20,
  db = prisma,
}) {
  const where = {
    ...buildScopeWhere(actor, "transactions", "view"),
  };

  if (filters.propertyId) where.propertyId = filters.propertyId;
  if (filters.status) where.status = filters.status;
  if (filters.dealType) where.dealType = filters.dealType;
  if (filters.customerId) {
    where.parties = { some: { customerId: filters.customerId } };
  }

  const includeFinancials =
    actor.role === "owner" || hasPermission(actor, "transactions.view");

  const skip = (page - 1) * pageSize;
  const [total, rows] = await Promise.all([
    db.propertyTransaction.count({ where }),
    db.propertyTransaction.findMany({
      where,
      include: TRANSACTION_INCLUDE,
      orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
      skip,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map((row) =>
      serializeTransaction(row, {
        includePrivateNotes: canViewTransactionPrivate(actor, row),
        includeFinancials,
        partyPhoneResolver: (customer) => canViewCustomerContact(actor, customer),
      }),
    ),
    pagination: buildPaginationMeta({ page, pageSize, total }),
  };
}

export async function getTransactionById({ actor, transactionId, db = prisma }) {
  const row = await db.propertyTransaction.findFirst({
    where: {
      id: transactionId,
      ...buildScopeWhere(actor, "transactions", "view"),
    },
    include: TRANSACTION_INCLUDE,
  });

  if (!row) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "معامله مورد نظر یافت نشد یا به آن دسترسی ندارید.",
    };
  }

  return {
    ok: true,
    transaction: serializeTransaction(row, {
      includePrivateNotes: canViewTransactionPrivate(actor, row),
      includeFinancials: actor.role === "owner" || hasPermission(actor, "transactions.view"),
      partyPhoneResolver: (customer) => canViewCustomerContact(actor, customer),
    }),
  };
}

export async function createTransaction({ actor, input, db = prisma }) {
  const assignee = await resolveAssignableMember({
    db,
    actor,
    resource: "transactions",
    requestedMemberId: input.agentId,
  });
  if (!assignee.ok) return assignee;

  const propertyInWorkspace = await db.property.findFirst({
    where: { id: input.propertyId, workspaceId: actor.workspaceId },
    select: { id: true, title: true, code: true, status: true },
  });

  if (!propertyInWorkspace) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_PROPERTY",
      error: "فایل ملکی انتخاب‌شده در این فضای کاری یافت نشد.",
    };
  }

  const status = input.status || "pending";
  const requiredPropertyScope = status === "completed" ? "manage" : "view";
  const propertyScoped = await db.property.findFirst({
    where: {
      id: input.propertyId,
      ...buildScopeWhere(actor, "properties", requiredPropertyScope),
    },
    select: { id: true, title: true, code: true, status: true },
  });

  if (!propertyScoped) {
    return {
      ok: false,
      status: 403,
      code: "FORBIDDEN_PROPERTY_SCOPE",
      error: "شما مجوز ثبت معامله برای این فایل ملکی در محدوده دسترسی فعلی خود را ندارید.",
    };
  }

  const financials = validateFinancialFields({
    dealType: input.dealType,
    finalPrice: input.finalPrice,
    finalDeposit: input.finalDeposit,
    finalMonthlyRent: input.finalMonthlyRent,
  });
  if (!financials.ok) return financials;

  const partiesInput = Array.isArray(input.parties) ? input.parties : [];
  if (partiesInput.length === 0) {
    return {
      ok: false,
      status: 400,
      code: "PARTIES_REQUIRED",
      error: "حداقل یک طرف معامله باید ثبت شود.",
    };
  }

  const partyCustomerIds = [...new Set(partiesInput.map((p) => p.customerId))];
  const workspaceCustomers = await db.customer.findMany({
    where: {
      id: { in: partyCustomerIds },
      workspaceId: actor.workspaceId,
    },
    select: { id: true, agentId: true },
  });

  if (workspaceCustomers.length !== partyCustomerIds.length) {
    return {
      ok: false,
      status: 400,
      code: "INVALID_CUSTOMER",
      error: "یک یا چند طرف معامله در این فضای کاری یافت نشد.",
    };
  }

  for (const cust of workspaceCustomers) {
    if (!canViewCustomerContact(actor, cust)) {
      return {
        ok: false,
        status: 403,
        code: "FORBIDDEN_CUSTOMER_SCOPE",
        error: "شما مجوز ثبت معامله برای یکی از اشخاص خارج از محدوده دسترسی خود را ندارید.",
      };
    }
  }

  const buyerSide = new Set(
    partiesInput.filter((p) => p.role === "buyer" || p.role === "tenant").map((p) => p.customerId),
  );
  const sellerSide = new Set(
    partiesInput.filter((p) => p.role === "seller" || p.role === "landlord").map((p) => p.customerId),
  );
  for (const id of buyerSide) {
    if (sellerSide.has(id)) {
      return {
        ok: false,
        status: 400,
        code: "CONFLICTING_PARTY_ROLES",
        error: "یک شخص نمی‌تواند هم‌زمان خریدار/مستأجر و فروشنده/موجر در یک معامله باشد.",
      };
    }
  }

  if (status === "pending") {
    const existingPending = await db.propertyTransaction.findFirst({
      where: {
        workspaceId: actor.workspaceId,
        propertyId: propertyScoped.id,
        status: "pending",
      },
      select: { id: true },
    });
    if (existingPending) {
      return {
        ok: false,
        status: 409,
        code: "ACTIVE_TRANSACTION_EXISTS",
        error: "برای این فایل هم‌اکنون یک معامله در جریان ثبت شده است.",
      };
    }
  }

  const uniqueParties = [];
  const seenPartyKeys = new Set();
  for (const p of partiesInput) {
    const key = `${p.customerId}:${p.role}`;
    if (seenPartyKeys.has(key)) continue;
    seenPartyKeys.add(key);
    uniqueParties.push(p);
  }

  const now = new Date();
  const commissionAmount = toBigIntOrNull(input.commissionAmount);

  try {
    const created = await db.$transaction(async (tx) => {
      const transaction = await tx.propertyTransaction.create({
        data: {
          workspaceId: actor.workspaceId,
          propertyId: propertyScoped.id,
          agentId: assignee.memberId,
          dealType: input.dealType,
          status,
          transactionDate: input.transactionDate ? new Date(input.transactionDate) : now,
          finalPrice: financials.finalPrice,
          finalDeposit: financials.finalDeposit,
          finalMonthlyRent: financials.finalMonthlyRent,
          commissionAmount,
          contractRef: input.contractRef ? String(input.contractRef).trim() : null,
          notes: input.notes || "",
          completedAt: status === "completed" ? now : null,
          cancelledAt: status === "cancelled" ? now : null,
          parties: {
            create: uniqueParties.map((p) => ({
              customerId: p.customerId,
              role: p.role,
              isPrimary: Boolean(p.isPrimary),
              sharePercent: p.sharePercent ?? null,
              notes: p.notes || "",
            })),
          },
        },
        include: TRANSACTION_INCLUDE,
      });

      if (status === "completed") {
        await tx.property.update({
          where: { id: propertyScoped.id },
          data: { status: input.dealType === "sale" ? "sold" : "rented" },
        });
      }

      await tx.activityLog.create({
        data: {
          workspaceId: actor.workspaceId,
          actorId: actor.id,
          type: "transaction",
          title: status === "completed" ? "معامله قطعی ثبت شد" : "معامله در جریان ثبت شد",
          description: `معامله برای «${propertyScoped.title}» (${propertyScoped.code}) ثبت شد.`,
          targetType: "property",
          targetId: propertyScoped.id,
        },
      });

      return transaction;
    });

    return {
      ok: true,
      transaction: serializeTransaction(created, {
        includePrivateNotes: canViewTransactionPrivate(actor, created),
        includeFinancials: true,
        partyPhoneResolver: (customer) => canViewCustomerContact(actor, customer),
      }),
    };
  } catch (error) {
    if (error?.code === "P2002") {
      return {
        ok: false,
        status: 409,
        code: "ACTIVE_TRANSACTION_EXISTS",
        error: "برای این فایل هم‌اکنون یک معامله در جریان ثبت شده است.",
      };
    }
    throw error;
  }
}

export async function updateTransaction({ actor, transactionId, input, db = prisma }) {
  const existing = await db.propertyTransaction.findFirst({
    where: {
      id: transactionId,
      ...buildScopeWhere(actor, "transactions", "manage"),
    },
    include: {
      property: { select: { id: true, title: true, code: true, agentId: true } },
    },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "معامله مورد نظر یافت نشد یا مجوز ویرایش آن را ندارید.",
    };
  }

  if (existing.status === "cancelled") {
    return {
      ok: false,
      status: 409,
      code: "INVALID_STATUS_TRANSITION",
      error: "معامله لغوشده قابل بازگشایی یا ویرایش نیست.",
    };
  }

  if (existing.status === "completed") {
    return {
      ok: false,
      status: 409,
      code: "COMPLETED_TRANSACTION_LOCKED",
      error:
        "معامله تکمیل‌شده قفل است. برای اصلاح یا برگشت، از عملیات مجاز «برگشت معامله» همراه با ثبت دلیل استفاده کنید.",
    };
  }

  const nextDealType = input.dealType ?? existing.dealType;
  const financials = validateFinancialFields({
    dealType: nextDealType,
    finalPrice: input.finalPrice !== undefined ? input.finalPrice : existing.finalPrice,
    finalDeposit: input.finalDeposit !== undefined ? input.finalDeposit : existing.finalDeposit,
    finalMonthlyRent:
      input.finalMonthlyRent !== undefined ? input.finalMonthlyRent : existing.finalMonthlyRent,
  });
  if (!financials.ok) return financials;

  const nextStatus = input.status ?? existing.status;
  if (nextStatus === "completed") {
    const propertyCanManage = await db.property.findFirst({
      where: {
        id: existing.propertyId,
        ...buildScopeWhere(actor, "properties", "manage"),
      },
      select: { id: true },
    });
    if (!propertyCanManage) {
      return {
        ok: false,
        status: 403,
        code: "FORBIDDEN_PROPERTY_SCOPE",
        error: "شما مجوز تغییر وضعیت این فایل ملکی به معامله‌شده را ندارید.",
      };
    }
  }

  const now = new Date();
  const data = {
    dealType: nextDealType,
    status: nextStatus,
    finalPrice: financials.finalPrice,
    finalDeposit: financials.finalDeposit,
    finalMonthlyRent: financials.finalMonthlyRent,
    ...(input.transactionDate !== undefined
      ? { transactionDate: new Date(input.transactionDate) }
      : {}),
    ...(input.commissionAmount !== undefined
      ? { commissionAmount: toBigIntOrNull(input.commissionAmount) }
      : {}),
    ...(input.contractRef !== undefined
      ? { contractRef: input.contractRef ? String(input.contractRef).trim() : null }
      : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
  };

  if (nextStatus === "completed") {
    data.completedAt = now;
    data.cancelledAt = null;
  } else if (nextStatus === "cancelled") {
    data.cancelledAt = now;
  }

  const updated = await db.$transaction(async (tx) => {
    const row = await tx.propertyTransaction.update({
      where: { id: existing.id },
      data,
      include: TRANSACTION_INCLUDE,
    });

    if (nextStatus === "completed") {
      await tx.property.update({
        where: { id: existing.propertyId },
        data: { status: nextDealType === "sale" ? "sold" : "rented" },
      });
    }

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "transaction",
        title:
          nextStatus === "completed"
            ? "معامله تکمیل شد"
            : nextStatus === "cancelled"
              ? "معامله در جریان لغو شد"
              : "معامله به‌روزرسانی شد",
        description: `معامله فایل «${existing.property.title}» به‌روزرسانی شد.`,
        targetType: "property",
        targetId: existing.propertyId,
      },
    });

    return row;
  });

  return {
    ok: true,
    transaction: serializeTransaction(updated, {
      includePrivateNotes: canViewTransactionPrivate(actor, updated),
      includeFinancials: true,
      partyPhoneResolver: (customer) => canViewCustomerContact(actor, customer),
    }),
  };
}

export async function cancelTransaction({ actor, transactionId, db = prisma }) {
  return updateTransaction({
    actor,
    transactionId,
    input: { status: "cancelled" },
    db,
  });
}

export async function reverseTransaction({
  actor,
  transactionId,
  reason,
  revertPropertyStatus = true,
  db = prisma,
}) {
  const cleanReason = String(reason || "").trim();
  if (cleanReason.length < 5) {
    return {
      ok: false,
      status: 400,
      code: "REASON_REQUIRED",
      error: "ثبت دلیل حداقل ۵ کاراکتری برای برگشت معامله تکمیل‌شده الزامی است.",
    };
  }

  const existing = await db.propertyTransaction.findFirst({
    where: {
      id: transactionId,
      ...buildScopeWhere(actor, "transactions", "manage"),
    },
    include: {
      property: { select: { id: true, title: true, code: true } },
    },
  });

  if (!existing) {
    return {
      ok: false,
      status: 404,
      code: "NOT_FOUND",
      error: "معامله مورد نظر یافت نشد یا مجوز برگشت آن را ندارید.",
    };
  }

  if (existing.status !== "completed") {
    return {
      ok: false,
      status: 409,
      code: "NOT_COMPLETED",
      error: "فقط معاملات تکمیل‌شده قابل برگشت هستند.",
    };
  }

  if (revertPropertyStatus) {
    const canManageProp = await db.property.findFirst({
      where: {
        id: existing.propertyId,
        ...buildScopeWhere(actor, "properties", "manage"),
      },
      select: { id: true },
    });
    if (!canManageProp) {
      return {
        ok: false,
        status: 403,
        code: "FORBIDDEN_PROPERTY_SCOPE",
        error: "شما مجوز بازگرداندن وضعیت این فایل ملکی را ندارید.",
      };
    }
  }

  const now = new Date();
  const reversed = await db.$transaction(async (tx) => {
    const row = await tx.propertyTransaction.update({
      where: { id: existing.id },
      data: {
        status: "cancelled",
        cancelledAt: now,
        reversedAt: now,
        reversalReason: cleanReason,
      },
      include: TRANSACTION_INCLUDE,
    });

    if (revertPropertyStatus) {
      await tx.property.update({
        where: { id: existing.propertyId },
        data: { status: "active" },
      });
    }

    await tx.activityLog.create({
      data: {
        workspaceId: actor.workspaceId,
        actorId: actor.id,
        type: "transaction",
        title: "معامله تکمیل‌شده برگشت خورد",
        description: `معامله فایل «${existing.property.title}» برگشت داده شد. دلیل: ${cleanReason}`,
        targetType: "property",
        targetId: existing.propertyId,
      },
    });

    return row;
  });

  return {
    ok: true,
    transaction: serializeTransaction(reversed, {
      includePrivateNotes: canViewTransactionPrivate(actor, reversed),
      includeFinancials: true,
      partyPhoneResolver: (customer) => canViewCustomerContact(actor, customer),
    }),
  };
}
