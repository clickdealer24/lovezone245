import type { Timestamp } from 'firebase/firestore';

export type VideoPlatform = 'drive' | 'facebook' | 'mega' | 'terabox' | 'direct' | 'other' | 'youtube' | 'image';
export type VideoRatio = '16/9' | '9/16';
export type VideoTab = 'all' | 'video' | 'shorts' | 'image';

export interface SiteAdsSettings {
  enabled?: boolean;
  feedEvery?: number;
  global?: string;
  hero?: string;
  top?: string;
  feed?: string;
  playerTop?: string;
  player?: string;
  preplay?: string;
  preplaySeconds?: number;
  bottom?: string;
  sticky?: string;
}

export interface SitePaymentSettings {
  bkash?: string;
  nagad?: string;
  minDeposit?: number;
  minWithdraw?: number;
}

export interface SiteVerifySettings {
  enabled?: boolean;
  urls?: string;
  url?: string;
  steps?: number;
  seconds?: number;
  mode?: 'video' | 'session' | 'hour';
  skipPaid?: boolean;
  title?: string;
  label?: string;
}

export interface SiteAdblockSettings {
  enabled?: boolean;
  mode?: 'warn' | 'block';
  title?: string;
  text?: string;
}

export interface HeroBannerItem {
  id: string;
  image: string;
  title?: string;
  link?: string;
}

export interface SiteSettings {
  siteName?: string;
  logo?: string;
  heroBg?: string;
  heroBanners?: HeroBannerItem[];
  heroTitle?: string;
  heroText?: string;
  announce?: string;
  facebook?: string;
  telegram?: string;
  youtube?: string;
  whatsapp?: string;
  payment?: SitePaymentSettings;
  verify?: SiteVerifySettings;
  adblock?: SiteAdblockSettings;
  ads?: SiteAdsSettings;
}

export interface VideoItem {
  id: string;
  title: string;
  url?: string;
  downloadUrl?: string;
  storagePath?: string;
  platform: VideoPlatform;
  thumb?: string;
  thumbAuto?: string;
  ratio: VideoRatio;
  paid: boolean;
  price: number;
  desc?: string;
  hidden?: boolean;
  allowDownload?: boolean;
  views?: number;
  createdAt?: Timestamp | number | null;
}

export interface UserProfile {
  id?: string;
  email: string;
  name: string;
  balance: number;
  createdAt?: Timestamp | null;
}

export type TransactionStatus = 'pending' | 'approved' | 'paid' | 'rejected';

export interface DepositItem {
  id: string;
  uid: string;
  email: string;
  method: string;
  trx: string;
  amount: number;
  status: TransactionStatus;
  by?: string;
  at?: Timestamp | null;
}

export interface WithdrawalItem {
  id: string;
  uid: string;
  email: string;
  method: string;
  number: string;
  amount: number;
  status: TransactionStatus;
  by?: string;
  at?: Timestamp | null;
}

export interface PurchaseItem {
  id: string;
  uid: string;
  vid: string;
  title: string;
  price: number;
  at?: Timestamp | null;
}

export interface NotificationItem {
  id: string;
  to: string;
  title: string;
  body: string;
  at?: Timestamp | null;
}

export interface ChatSummary {
  id: string;
  name?: string;
  email?: string;
  last?: string;
  lastAt?: Timestamp | null;
  unreadAdmin?: boolean;
  unreadUser?: boolean;
}

export interface ChatMessage {
  id: string;
  from: 'user' | 'admin';
  text: string;
  at?: Timestamp | null;
}

export type AdminTab =
  | 'dash'
  | 'videos'
  | 'history'
  | 'banners'
  | 'dep'
  | 'wd'
  | 'users'
  | 'notify'
  | 'chat'
  | 'settings';
