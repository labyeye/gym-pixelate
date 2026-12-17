import {
  CalendarDays,
  Dumbbell,
  Apple,
  Ruler,
  LockKeyhole,
  ShoppingBag,
  Tag,
  Wallet,
  Wrench,
  Megaphone,
  UserCog,
  UserCheck,
  FolderLock,
  Trophy,
  type LucideIcon,
} from "lucide-react";

/**
 * Optional parts of NestGym. The owner can switch each one off in Settings > Modules; its menu
 * entries and pages then disappear. Core screens (members, plans, invoices, reports,
 * subscription, settings) are always on. A module missing from Settings.modules counts as ON, except those in DEFAULT_OFF (OFF until the owner enables them).
 */
export interface GymModule {
  key: string;
  label: string;
  desc: string;
  icon: LucideIcon;
  paths: string[];
}

export const MODULES: GymModule[] = [
  {
    key: "pos",
    label: "Shop / POS",
    desc: "Sell supplements, merchandise and day passes at the desk.",
    icon: ShoppingBag,
    paths: ["/shop"],
  },
  {
    key: "personalTraining",
    label: "Personal training",
    desc: "PT packages, sessions and trainer commission.",
    icon: Dumbbell,
    paths: ["/personal-training", "/trainers"],
  },
  {
    key: "classes",
    label: "Group classes",
    desc: "Class schedule, bookings and waitlist.",
    icon: CalendarDays,
    paths: ["/classes"],
  },
  {
    key: "workoutDiet",
    label: "Workout & diet plans",
    desc: "Workout and diet templates for members.",
    icon: Apple,
    paths: ["/workout-diet"],
  },
  {
    key: "lockers",
    label: "Lockers",
    desc: "Locker allotment and rent.",
    icon: LockKeyhole,
    paths: ["/lockers"],
  },
  {
    key: "coupons",
    label: "Coupons & offers",
    desc: "Discount codes and offers.",
    icon: Tag,
    paths: ["/coupons"],
  },
  {
    key: "expenses",
    label: "Expenses",
    desc: "Track gym expenses.",
    icon: Wallet,
    paths: ["/expenses"],
  },
  {
    key: "equipment",
    label: "Equipment",
    desc: "Equipment list and maintenance tracker.",
    icon: Wrench,
    paths: ["/equipment", "/vendors"],
  },
  {
    key: "announcements",
    label: "Announcements",
    desc: "Broadcast notices to members.",
    icon: Megaphone,
    paths: ["/announcements"],
  },
  {
    key: "vault",
    label: "Document vault",
    desc: "Store and send member documents.",
    icon: FolderLock,
    paths: ["/vault"],
  },
  {
    key: "tournaments",
    label: "Tournaments",
    desc: "Run gym events and let members register for them.",
    icon: Trophy,
    paths: ["/tournaments"],
  },
  {
    key: "trainerAttendance",
    label: "Trainer attendance & leave",
    desc: "Trainers check in / out and request leave; owner approves.",
    icon: UserCheck,
    paths: [],
  },
  {
    key: "staffAttendance",
    label: "Staff attendance & leave",
    desc: "Front desk and other staff check in / out and request leave; owner approves.",
    icon: UserCheck,
    paths: [],
  },
  {
    key: "memberAttendance",
    label: "Member attendance",
    desc: "Check members in and out at the desk, with an optional WhatsApp message.",
    icon: UserCheck,
    paths: [],
  },
];

export type ModuleFlags = Record<string, boolean> | null | undefined;

// opt-in modules: off until the owner switches them on in Settings > Modules
const DEFAULT_OFF = [
  "trainerAttendance",
  "staffAttendance",
  "memberAttendance",
  "classes",
  "personalTraining",
  "workoutDiet",
  "pos",
  "tournaments",
  "coupons",
  "lockers",
];
export const moduleOn = (flags: ModuleFlags, key: string) =>
  DEFAULT_OFF.includes(key) ? flags?.[key] === true : flags?.[key] !== false;

export function moduleOfPath(path: string): GymModule | undefined {
  return MODULES.find((m) =>
    m.paths.some((p) => path === p || path.startsWith(p + "/")),
  );
}

// the attendance page is open while any of its three groups is on
const ATTENDANCE = ["trainerAttendance", "staffAttendance", "memberAttendance"];
export const pathEnabled = (flags: ModuleFlags, path: string) => {
  if (["/staff-attendance", "/leave", "/biometric", "/payroll"].includes(path))
    return ATTENDANCE.some((k) => moduleOn(flags, k));
  const m = moduleOfPath(path);
  return !m || moduleOn(flags, m.key);
};
