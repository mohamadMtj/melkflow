import { hoursAgo, pastDateTime } from "@/lib/dates";

export function createMockTeam() {
  return [
    {
      id: "u-1",
      name: "علی صادقی",
      email: "ali.sadeghi@example.com",
      phone: "09121110022",
      role: "owner",
      status: "active",
      title: "مالک دفتر",
      joinedAt: pastDateTime(730, "09:00"),
      lastActive: hoursAgo(0.2),
      invitedAt: null,
    },
    {
      id: "u-2",
      name: "مریم تهرانی",
      email: "maryam.tehrani@example.com",
      phone: "09123456789",
      role: "manager",
      status: "active",
      title: "مدیر فروش",
      joinedAt: pastDateTime(420, "09:30"),
      lastActive: hoursAgo(1.5),
      invitedAt: null,
    },
    {
      id: "u-3",
      name: "حسین کاظمی",
      email: "hossein.kazemi@example.com",
      phone: "09351112233",
      role: "agent",
      status: "active",
      title: "مشاور فروش",
      joinedAt: pastDateTime(230, "10:15"),
      lastActive: hoursAgo(4),
      invitedAt: null,
    },
    {
      id: "u-4",
      name: "نگین رستمی",
      email: "negin.rostami@example.com",
      phone: "09122223344",
      role: "agent",
      status: "active",
      title: "مشاور اجاره",
      joinedAt: pastDateTime(125, "11:00"),
      lastActive: hoursAgo(0.5),
      invitedAt: null,
    },
    {
      id: "u-5",
      name: "بهرام توکلی",
      email: "bahram.tavakoli@example.com",
      phone: "09120001122",
      role: "agent",
      status: "invited",
      title: "مشاور فروش",
      joinedAt: null,
      lastActive: null,
      invitedAt: pastDateTime(1, "13:10"),
    },
  ];
}

export function createMockWorkspace() {
  return {
    id: "ws-1",
    name: "دفتر املاک آرمان",
    city: "تهران",
    phone: "02188776655",
    address: "تهران، سعادت‌آباد، بلوار دریا، پلاک ۸۸",
    createdAt: pastDateTime(760, "09:00"),
  };
}

export function createMockPreferences() {
  return {
    pushFollowUpReminders: true,
    showDashboardFollowUps: true,
    defaultPropertyStatus: "active",
  };
}
