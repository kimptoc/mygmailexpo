// Fallback for using MaterialIcons on Android and web.

import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { type SFSymbol, SymbolWeight } from 'expo-symbols';
import { ComponentProps } from 'react';
import { type ColorValue, type OpaqueColorValue, type StyleProp, type TextStyle } from 'react-native';

type IconMapping = Record<SFSymbol, ComponentProps<typeof MaterialIcons>['name']>;
type IconSymbolName = keyof typeof MAPPING;

/**
 * Add your SF Symbols to Material Icons mappings here.
 * - see Material Icons in the [Icons Directory](https://icons.expo.fyi).
 * - see SF Symbols in the [SF Symbols](https://developer.apple.com/sf-symbols/) app.
 */
const MAPPING = {
  'house.fill': 'home',
  'paperplane.fill': 'send',
  'chevron.left.forwardslash.chevron.right': 'code',
  'chevron.right': 'chevron-right',
  'folder': 'folder',
  'plus': 'add',
  'minus': 'remove',
  'chevron.down': 'keyboard-arrow-down',
  'chevron.forward': 'chevron-right',
  'chevron.left': 'chevron-left',
  'envelope.fill': 'mail',
  'person.fill': 'person',
  'magnifyingglass': 'search',
  'clock': 'schedule',
  'checkmark': 'check',
  'checkmark.circle': 'check-circle',
  'tray.fill': 'inbox',
  'exclamationmark.triangle.fill': 'error',
  'xmark': 'close',
  'tag.slash': 'label-off',
  'archivebox': 'archive',
  'trash': 'delete',
  'envelope.badge': 'mark-email-unread',
  'arrow.clockwise': 'refresh',
  'exclamationmark.triangle': 'warning',
  'info.circle': 'info',
  'xmark.circle.fill': 'cancel',
  'tag': 'label',
  'paperclip': 'attach-file',
  'star': 'star-border',
  'star.fill': 'star',
  'arrow.up.right.square': 'open-in-new',
} as IconMapping;

/**
 * An icon component that uses native SF Symbols on iOS, and Material Icons on Android and web.
 * This ensures a consistent look across platforms, and optimal resource usage.
 * Icon `name`s are based on SF Symbols and require manual mapping to Material Icons.
 */
export function IconSymbol({
  name,
  size = 24,
  color,
  style,
}: {
  name: IconSymbolName;
  size?: number;
  color: ColorValue;
  style?: StyleProp<TextStyle>;
  weight?: SymbolWeight;
}) {
  return <MaterialIcons color={color as string | OpaqueColorValue} size={size} name={MAPPING[name]} style={style} />;
}
