import type { ComponentType } from 'react';
import type { Slide, Settings } from './api';

declare const TopSlider: ComponentType<{
  slides: Slide[];
  settings: Settings;
  language?: string;
  onNavigate?: ((to: string) => void) | false;
  forceMobile?: boolean;
  className?: string;
}>;
export default TopSlider;
