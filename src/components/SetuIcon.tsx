import React from 'react';
import { Platform, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Clock,
  Compass,
  CreditCard,
  Box,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Globe,
  Hammer,
  Heart,
  Home,
  Layers,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Navigation,
  Pause,
  Phone,
  Play,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Sparkles,
  Star,
  Store,
  Sun,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  User,
  Video,
  Volume2,
  VolumeX,
  Wallet,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';

export type SetuIconName =
  | 'alert'
  | 'arrow-left'
  | 'arrow-right'
  | 'award'
  | 'bell'
  | 'bookmark'
  | 'bookmark-check'
  | 'briefcase'
  | 'building'
  | 'calendar'
  | 'camera'
  | 'check'
  | 'check-circle'
  | 'chevron-down'
  | 'chevron-right'
  | 'chevron-up'
  | 'clipboard-list'
  | 'clock'
  | 'compass'
  | 'credit-card'
  | 'cube'
  | 'download'
  | 'eye'
  | 'eye-off'
  | 'file-check'
  | 'file-text'
  | 'globe'
  | 'hammer'
  | 'heart'
  | 'home'
  | 'layers'
  | 'layout-dashboard'
  | 'lock'
  | 'log-in'
  | 'log-out'
  | 'map-pin'
  | 'message'
  | 'mic'
  | 'mic-off'
  | 'moon'
  | 'navigation'
  | 'pause'
  | 'phone'
  | 'play'
  | 'plus'
  | 'receipt'
  | 'refresh'
  | 'rotate'
  | 'search'
  | 'send'
  | 'shield-check'
  | 'cart'
  | 'sliders'
  | 'sparkles'
  | 'star'
  | 'store'
  | 'sun'
  | 'trash'
  | 'trending-down'
  | 'trending-up'
  | 'upload'
  | 'user'
  | 'video'
  | 'volume'
  | 'volume-x'
  | 'wallet'
  | 'wrench'
  | 'x'
  | 'x-circle'
  | 'zap';

const WEB_ICONS: Record<SetuIconName, React.ComponentType<any>> = {
  alert: AlertTriangle,
  'arrow-left': ArrowLeft,
  'arrow-right': ArrowRight,
  award: Award,
  bell: Bell,
  bookmark: Bookmark,
  'bookmark-check': BookmarkCheck,
  briefcase: Briefcase,
  building: Building2,
  calendar: Calendar,
  camera: Camera,
  check: Check,
  'check-circle': CheckCircle2,
  'chevron-down': ChevronDown,
  'chevron-right': ChevronRight,
  'chevron-up': ChevronUp,
  'clipboard-list': ClipboardList,
  clock: Clock,
  compass: Compass,
  'credit-card': CreditCard,
  cube: Box,
  download: Download,
  eye: Eye,
  'eye-off': EyeOff,
  'file-check': FileCheck2,
  'file-text': FileText,
  globe: Globe,
  hammer: Hammer,
  heart: Heart,
  home: Home,
  layers: Layers,
  'layout-dashboard': LayoutDashboard,
  lock: Lock,
  'log-in': LogIn,
  'log-out': LogOut,
  'map-pin': MapPin,
  message: MessageSquare,
  mic: Mic,
  'mic-off': MicOff,
  moon: Moon,
  navigation: Navigation,
  pause: Pause,
  phone: Phone,
  play: Play,
  plus: Plus,
  receipt: Receipt,
  refresh: RefreshCw,
  rotate: RotateCcw,
  search: Search,
  send: Send,
  'shield-check': ShieldCheck,
  cart: ShoppingCart,
  sliders: SlidersHorizontal,
  sparkles: Sparkles,
  star: Star,
  store: Store,
  sun: Sun,
  trash: Trash2,
  'trending-down': TrendingDown,
  'trending-up': TrendingUp,
  upload: Upload,
  user: User,
  video: Video,
  volume: Volume2,
  'volume-x': VolumeX,
  wallet: Wallet,
  wrench: Wrench,
  x: X,
  'x-circle': XCircle,
  zap: Zap,
};

const NATIVE_FEATHER_FALLBACK: Record<SetuIconName, string> = {
  alert: 'alert-triangle',
  'arrow-left': 'arrow-left',
  'arrow-right': 'arrow-right',
  award: 'award',
  bell: 'bell',
  bookmark: 'bookmark',
  'bookmark-check': 'bookmark',
  briefcase: 'briefcase',
  building: 'layers',
  calendar: 'calendar',
  camera: 'camera',
  check: 'check',
  'check-circle': 'check-circle',
  'chevron-down': 'chevron-down',
  'chevron-right': 'chevron-right',
  'chevron-up': 'chevron-up',
  'clipboard-list': 'list',
  clock: 'clock',
  compass: 'compass',
  'credit-card': 'credit-card',
  cube: 'box',
  download: 'download',
  eye: 'eye',
  'eye-off': 'eye-off',
  'file-check': 'file-text',
  'file-text': 'file-text',
  globe: 'globe',
  hammer: 'tool',
  heart: 'heart',
  home: 'home',
  layers: 'layers',
  'layout-dashboard': 'grid',
  lock: 'lock',
  'log-in': 'log-in',
  'log-out': 'log-out',
  'map-pin': 'map-pin',
  message: 'message-square',
  mic: 'mic',
  'mic-off': 'mic-off',
  moon: 'moon',
  navigation: 'navigation',
  pause: 'pause',
  phone: 'phone',
  play: 'play',
  plus: 'plus',
  receipt: 'file-text',
  refresh: 'refresh-cw',
  rotate: 'rotate-ccw',
  search: 'search',
  send: 'send',
  'shield-check': 'shield',
  cart: 'shopping-cart',
  sliders: 'sliders',
  sparkles: 'star',
  star: 'star',
  store: 'shopping-bag',
  sun: 'sun',
  trash: 'trash-2',
  'trending-down': 'trending-down',
  'trending-up': 'trending-up',
  upload: 'upload',
  user: 'user',
  video: 'video',
  volume: 'volume-2',
  'volume-x': 'volume-x',
  wallet: 'credit-card',
  wrench: 'tool',
  x: 'x',
  'x-circle': 'x-circle',
  zap: 'zap',
};

interface SetuIconProps {
  name: SetuIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  fill?: string;
  animated?: 'sparkle' | 'bolt' | 'pop' | 'theme';
}

export const SetuIcon: React.FC<SetuIconProps> = ({
  name,
  size = 18,
  color = '#0F172A',
  strokeWidth = 2,
  fill = 'none',
  animated,
}) => {
  if (Platform.OS === 'web') {
    const LucideComp = WEB_ICONS[name] || Sparkles;
    if (animated) {
      const animCss =
        animated === 'sparkle'
          ? 'setuSparkleFloat 2.8s ease-in-out infinite'
          : animated === 'bolt'
          ? 'setuBoltPulse 2.1s ease-in-out infinite'
          : animated === 'pop'
          ? 'setuPopIn 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards'
          : undefined;
      return (
        <View
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            ...(animCss ? ({ animation: animCss } as any) : null),
            ...(animated === 'theme' ? ({ transition: 'transform 0.4s cubic-bezier(0.22, 1, 0.36, 1)' } as any) : null),
          }}
        >
          <LucideComp size={size} color={color} strokeWidth={strokeWidth} fill={fill} />
        </View>
      );
    }
    return <LucideComp size={size} color={color} strokeWidth={strokeWidth} fill={fill} />;
  }
  const featherName = NATIVE_FEATHER_FALLBACK[name] || 'circle';
  const ionName = (
    featherName === 'check-circle' ? 'checkmark-circle-outline' :
    featherName === 'alert-triangle' ? 'warning-outline' :
    featherName === 'x' ? 'close' :
    featherName === 'search' ? 'search' :
    featherName === 'bell' ? 'notifications-outline' :
    featherName === 'map-pin' ? 'location-outline' :
    featherName === 'phone' ? 'call-outline' :
    featherName === 'user' ? 'person-outline' :
    featherName === 'shield' ? 'shield-checkmark-outline' :
    featherName === 'zap' ? 'flash-outline' :
    featherName === 'clock' ? 'time-outline' :
    featherName === 'camera' ? 'camera-outline' :
    featherName === 'video' ? 'videocam-outline' :
    featherName === 'mic' ? 'mic-outline' :
    featherName === 'star' ? 'star-outline' :
    featherName === 'home' ? 'home-outline' :
    featherName === 'settings' ? 'settings-outline' :
    'ellipse-outline'
  ) as any;
  return <Ionicons name={ionName} size={size} color={color} />;
};
