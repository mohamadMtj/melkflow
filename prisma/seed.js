import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const ownerEmail = String(process.env.SEED_OWNER_EMAIL || "").trim().toLowerCase();
  const ownerPassword = process.env.SEED_OWNER_PASSWORD || "";
  const ownerName = process.env.SEED_OWNER_NAME || "مالک فضای کاری";
  const workspaceName = process.env.SEED_WORKSPACE_NAME || "دفتر املاک ملک‌فلو";

  if (!ownerEmail || !ownerPassword) {
    console.log(
      "Skipping owner seed: set SEED_OWNER_EMAIL and SEED_OWNER_PASSWORD to initialize an owner account.",
    );
    return;
  }

  const passwordHash = await bcrypt.hash(ownerPassword, 12);

  await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email: ownerEmail },
      update: { name: ownerName },
      create: {
        email: ownerEmail,
        name: ownerName,
        passwordHash,
        isActive: true,
      },
    });

    const existingOwnerMembership = await tx.workspaceMember.findFirst({
      where: { userId: user.id, role: "owner", status: "active" },
      include: { workspace: true },
    });

    if (existingOwnerMembership) {
      console.log(`Owner already initialized in workspace: ${existingOwnerMembership.workspace.name}`);
      return;
    }

    const workspace = await tx.workspace.create({
      data: {
        name: workspaceName,
        city: "تهران",
      },
    });

    const member = await tx.workspaceMember.create({
      data: {
        workspaceId: workspace.id,
        userId: user.id,
        role: "owner",
        status: "active",
        permissionPreset: "full",
        title: "مالک دفتر",
        joinedAt: new Date(),
        lastActiveAt: new Date(),
      },
    });

    await tx.activityLog.create({
      data: {
        workspaceId: workspace.id,
        actorId: member.id,
        type: "workspace",
        title: "راه‌اندازی اولیه فضای کاری",
        description: `فضای کاری «${workspace.name}» ایجاد شد.`,
        targetType: "workspace",
        targetId: workspace.id,
      },
    });

    console.log(`Initialized workspace "${workspace.name}" with owner "${user.email}".`);
  });
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
