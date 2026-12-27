import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { EmailAttachment } from '@/types/gmail';
import { formatFileSize } from '@/utils/attachments';

export function AttachmentList({ attachments }: { attachments: EmailAttachment[] }) {
  const iconColor = useThemeColor({}, 'icon');
  const separatorColor = useThemeColor({}, 'separator');

  if (attachments.length === 0) return null;

  return (
    <View style={[styles.container, { borderColor: separatorColor }]} testID="attachment-list">
      <ThemedText style={styles.heading}>
        {attachments.length === 1 ? '1 attachment' : `${attachments.length} attachments`}
      </ThemedText>
      {attachments.map(({ filename, size }, index) => (
        <View key={index} style={styles.row}>
          <IconSymbol name="paperclip" size={18} color={iconColor} />
          <ThemedText style={styles.filename}>{filename}</ThemedText>
          {size !== undefined && (
            <ThemedText style={styles.size}>{formatFileSize(size)}</ThemedText>
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: 16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 8,
    gap: 6,
  },
  heading: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  filename: {
    flex: 1,
    // Web only: lets a long name without spaces wrap instead of overflowing.
    minWidth: 0,
    fontSize: 14,
    lineHeight: 20,
  },
  size: {
    fontSize: 13,
    lineHeight: 20,
    opacity: 0.7,
  },
});
