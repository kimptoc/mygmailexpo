import React from 'react';
import { View, Text, StyleSheet, Pressable } from 'react-native';
import { Email, getFromName, getSmartFormattedDate } from '@/types/gmail';
import { useThemeColor } from '@/hooks/use-theme-color';
import { LabelChip } from './LabelChip';
import { GmailLabel } from '@/types/folder';
import { useIsTintWhite } from '@/hooks/use-tint-contrast';
import { STAR_COLOR } from '@/constants/theme';
import { isChipLabel, isStarred } from '@/utils/add-label';

import { IconSymbol } from './ui/icon-symbol';

interface EmailItemProps {
  email: Email;
  currentDay: number;
  onPress: () => void;
  onLongPress?: () => void;
  onAvatarPress?: () => void;
  isSelected?: boolean;
  isSelectionMode?: boolean;
  labels?: Record<string, GmailLabel>;
  currentFolderId?: string;
}

const AVATAR_COLORS = [
  '#F44336', '#E91E63', '#9C27B0', '#673AB7', '#3F51B5',
  '#2196F3', '#03A9F4', '#00BCD4', '#009688', '#4CAF50',
  '#8BC34A', '#CDDC39', '#FFC107', '#FF9800', '#FF5722',
];

export function EmailItem({ 
  email, 
  currentDay,
  onPress, 
  onLongPress,
  onAvatarPress,
  isSelected,
  isSelectionMode,
  labels, 
  currentFolderId 
}: EmailItemProps) {
  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const tintColor = useThemeColor({}, 'tint');
  const separatorColor = useThemeColor({}, 'separator');
  const selectionColor = useThemeColor({}, 'selection');
  const isTintWhite = useIsTintWhite();
  const checkmarkColor = isTintWhite ? backgroundColor : '#FFFFFF';

  const senderName = getFromName(email.from);
  const firstLetter = senderName.charAt(0).toUpperCase() || '?';
  const formattedDate = getSmartFormattedDate(email.receivedDate, currentDay);

  // Generate color based on sender name
  const colorIndex = Math.abs(
    senderName.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0)
  ) % AVATAR_COLORS.length;
  const avatarColor = AVATAR_COLORS[colorIndex];

  const chipLabelIds = email.labelIds.filter(id => id !== currentFolderId && isChipLabel(id));
  const displayLabels = chipLabelIds
    .map(id => labels?.[id])
    .filter((label): label is GmailLabel => !!label)
    .slice(0, 3);

  const remainingLabelsCount = chipLabelIds.length - displayLabels.length;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.container,
        { 
          backgroundColor: isSelected ? selectionColor : pressed ? backgroundColor + '80' : backgroundColor,
          borderBottomColor: separatorColor
        },
      ]}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      {/* Avatar or Checkmark */}
      <Pressable 
        onPress={(e) => {
          if (onAvatarPress) {
            e.stopPropagation();
            onAvatarPress();
          }
        }}
        style={[
          styles.avatar, 
          { backgroundColor: isSelected ? tintColor : avatarColor }
        ]}
      >
        {isSelected ? (
          <IconSymbol name="checkmark" size={24} color={checkmarkColor} />
        ) : (
          <Text style={styles.avatarText}>{firstLetter}</Text>
        )}
      </Pressable>

      {/* Email content */}
      <View style={styles.content}>
        {/* Header row: sender name and date */}
        <View style={styles.headerRow}>
          <Text
            style={[
              styles.senderName,
              { color: textColor },
              email.isUnread && styles.unreadText,
            ]}
            numberOfLines={1}
          >
            {senderName}
          </Text>
          {isStarred(email) && (
            <View style={styles.star} accessible accessibilityLabel="Starred">
              <IconSymbol name="star.fill" size={16} color={STAR_COLOR} />
            </View>
          )}
          <Text style={[styles.date, { color: textColor + '99' }, email.isUnread && { color: tintColor, fontWeight: '600' }]}>
            {formattedDate}
          </Text>
        </View>

        {/* Subject */}
        <Text
          style={[
            styles.subject,
            { color: textColor },
            email.isUnread && styles.unreadText,
          ]}
          numberOfLines={1}
        >
          {email.subject}
        </Text>

        {/* Snippet */}
        <Text
          style={[styles.snippet, { color: textColor + '80' }]}
          numberOfLines={1}
        >
          {email.snippet}
        </Text>

        {/* Label Chips */}
        {displayLabels.length > 0 && (
          <View style={styles.labelsRow}>
            {displayLabels.map(label => (
              <LabelChip
                key={label.id}
                name={label.name}
                backgroundColor={label.backgroundColor ?? label.color?.backgroundColor}
                textColor={label.textColor ?? label.color?.textColor}
              />
            ))}
            {remainingLabelsCount > 0 && (
              <LabelChip name={`+${remainingLabelsCount}`} />
            )}
          </View>
        )}
      </View>

      {/* Unread indicator */}
      {email.isUnread && !isSelected && (
        <View style={[styles.unreadIndicator, { backgroundColor: tintColor }]} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    padding: 16,
    alignItems: 'flex-start',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  content: {
    flex: 1,
    gap: 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  senderName: {
    fontSize: 15,
    flex: 1,
    marginRight: 8,
  },
  star: {
    marginRight: 4,
  },
  date: {
    fontSize: 12,
  },
  subject: {
    fontSize: 14,
  },
  snippet: {
    fontSize: 13,
    lineHeight: 18,
  },
  unreadText: {
    fontWeight: '700',
  },
  unreadIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: 8,
    marginTop: 6,
  },
  labelsRow: {
    flexDirection: 'row',
    marginTop: 6,
    flexWrap: 'wrap',
  },
});
