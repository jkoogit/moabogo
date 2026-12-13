/**
 * [역할] 공개 UI/위젯 컴포넌트 배럴 내보내기 진입점
 */

// ============================================================================
// src/widgets/shell/index.ts
// 전역 셸 위젯 배럴 (AppHeader, CommandPalette, GlobalDrawerNav, QuickActionHost, ScrollTopFloatingWidget)
// ============================================================================

export {
  AppHeader,
  type AppHeaderProps,
  type DeviceViewportMode,
} from './AppHeader';
export { CommandPalette, type CommandPaletteProps } from './CommandPalette';
export { GlobalDrawerNav, type GlobalDrawerNavProps } from './GlobalDrawerNav';
export { QuickActionHost, type QuickActionHostProps } from './QuickActionHost';
export {
  ScrollTopFloatingWidget,
  type ScrollTopFloatingWidgetProps,
} from './ScrollTopFloatingWidget';
