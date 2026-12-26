import {
  Activity,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Bell,
  BotMessageSquare,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Copy,
  Droplets,
  Eye,
  EyeOff,
  FileText,
  Flame,
  LayoutDashboard,
  Leaf,
  ListChecks,
  Lock,
  LockOpen,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  NotebookPen,
  Pause,
  Pencil,
  Play,
  Plus,
  Scale,
  Search,
  Send,
  ShieldCheck,
  ShoppingBasket,
  Sparkles,
  Sun,
  Target,
  TrendingUp,
  User,
  Users,
  Utensils,
  UtensilsCrossed,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";

const iconMap: Record<string, LucideIcon> = {
  // Navigation & sections
  home: LayoutDashboard,
  dashboard: LayoutDashboard,
  diary: NotebookPen,
  grocery: ShoppingBasket,
  reports: BarChart3,
  monitoring: BarChart3,
  trending_up: TrendingUp,
  search: Search,
  smart_toy: BotMessageSquare,
  restaurant_menu: UtensilsCrossed,
  restaurant: Utensils,
  monitor_weight: Scale,
  activity: Activity,
  admin: ShieldCheck,
  picture_as_pdf: FileText,
  checklist: ListChecks,
  person: User,
  users: Users,
  lock: Lock,
  lock_open: LockOpen,
  logout: LogOut,

  // Meals, nutrition & health
  rice_bowl: ShoppingBasket,
  light_mode: Sun,
  dark_mode: Moon,
  eco: Leaf,
  local_fire_department: Flame,
  water_drop: Droplets,
  target: Target,
  bell: Bell,

  // Actions & controls
  add: Plus,
  close: X,
  menu: Menu,
  edit: Pencil,
  check: Check,
  copy: Copy,
  help: CircleHelp,
  zap: Zap,
  send: Send,
  mail: Mail,
  calendar_today: Calendar,
  chat_bubble: MessageCircle,
  auto_awesome: Sparkles,
  visibility: Eye,
  visibility_off: EyeOff,
  chevron_left: ChevronLeft,
  chevron_right: ChevronRight,
  arrow_forward: ArrowRight,
  arrow_back: ArrowLeft,
  arrow_up: ArrowUp,
  arrow_down: ArrowDown,
  arrow_up_right: ArrowUpRight,
  play: Play,
  pause: Pause,
};

export const LUCIDE_STROKE = 1.8;

export function Icon({ name }: { name: string }) {
  const Svg = iconMap[name] ?? CircleHelp;
  return (
    <span className="stitch-icon" aria-hidden="true">
      <Svg strokeWidth={LUCIDE_STROKE} aria-hidden="true" />
    </span>
  );
}

export function BellIcon() {
  return <Bell size={20} strokeWidth={LUCIDE_STROKE} aria-hidden="true" />;
}
