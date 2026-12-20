import { PrismaClient } from "@prisma/client";
import { normalizePhoneDigits } from "../src/lib/phone.js";

const prisma = new PrismaClient();

export async function runPeopleCrmBackfill(db = prisma) {
  const summary = {
    customersScanned: 0,
    phonesNormalized: 0,
    primaryRequirementsMarked: 0,
    inferredRolesCreated: { buyer: 0, tenant: 0 },
    rolesSkippedExisting: 0,
  };

  await db.$transaction(async (tx) => {
    const customers = await tx.customer.findMany({
      include: {
        requirements: { orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] },
        roles: true,
      },
      orderBy: { createdAt: "asc" },
    });

    summary.customersScanned = customers.length;

    for (const customer of customers) {
      const normalized = normalizePhoneDigits(customer.phone);
      if (normalized && customer.phoneNormalized !== normalized) {
        await tx.customer.update({
          where: { id: customer.id },
          data: { phoneNormalized: normalized },
        });
        summary.phonesNormalized += 1;
      }

      if (customer.requirements.length > 0 && !customer.requirements.some((r) => r.isPrimary)) {
        await tx.customerRequirement.update({
          where: { id: customer.requirements[0].id },
          data: { isPrimary: true },
        });
        summary.primaryRequirementsMarked += 1;
      }

      const existingRoles = new Set(customer.roles.map((r) => r.role));
      const inferredSet = new Set();
      for (const req of customer.requirements) {
        if (req.dealType === "sale") inferredSet.add("buyer");
        if (req.dealType === "rent") inferredSet.add("tenant");
      }

      for (const role of inferredSet) {
        if (existingRoles.has(role)) {
          summary.rolesSkippedExisting += 1;
          continue;
        }
        await tx.customerRole.create({
          data: {
            workspaceId: customer.workspaceId,
            customerId: customer.id,
            role,
            source: "inferred",
          },
        });
        existingRoles.add(role);
        summary.inferredRolesCreated[role] += 1;
      }
    }
  });

  return summary;
}

const isDirectExecution =
  process.argv[1] &&
  import.meta.url === new URL(`file:///${process.argv[1].replace(/\\/g, "/")}`).href;

if (isDirectExecution) {
  runPeopleCrmBackfill()
    .then((summary) => {
      console.log(JSON.stringify(summary, null, 2));
    })
    .catch((error) => {
      console.error("Backfill failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}
