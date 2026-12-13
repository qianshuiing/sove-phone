import iconGothicCandleCrow from '../assets/images/icon_gothic_candle_crow_1797188258046.jpg';
import type { BrandIconId } from '../types/models';

export interface BrandIconOption {
  id: BrandIconId;
  name: string;
  shortName: string;
  styleTag: string;
  description: string;
  src: string;
  imageClass?: string;
}

export const DEFAULT_BRAND_ICON_ID: BrandIconId = 'candle_crow';

export const OFFICIAL_BRAND_ICON: BrandIconOption = {
  id: 'candle_crow',
  name: '蜡烛与乌鸦',
  shortName: '蜡烛乌鸦',
  styleTag: '一笔哥特 · 乌鸦 × 绯红烛火 × 细长烛台',
  description:
    '象牙白底搭配墨黑一笔式流线剪影：乌鸦头部顺势化作修长哥特烛台，负空间镂空长烛并点缀绯红烛焰。',
  src: iconGothicCandleCrow,
  imageClass: 'scale-[1.32]',
};

export const BRAND_ICON_OPTIONS: BrandIconOption[] = [OFFICIAL_BRAND_ICON];

export function getBrandIconOption(_id?: string | null): BrandIconOption {
  return OFFICIAL_BRAND_ICON;
}
