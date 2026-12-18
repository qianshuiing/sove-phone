export type BottomTabId = 'home' | 'island' | 'simulator';

export type HomeAppId =
  | 'chat'
  | 'story'
  | 'contacts'
  | 'worldbook'
  | 'memory'
  | 'mask'
  | 'theme'
  | 'settings'
  | 'regex'
  | 'quickreply'
  | 'promptlab'
  | 'toolbox'
  | 'zcode'
  | 'moments'
  | 'xubuxue'
  | 'spirit';

export interface BottomNavItem {
  id: BottomTabId;
  label: string;
}

export interface HomeAppItem {
  id: HomeAppId;
  label: string;
}
