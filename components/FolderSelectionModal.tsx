import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Modal,
  TextInput,
  Pressable,
  ActivityIndicator,
  useWindowDimensions,
  AccessibilityInfo,
  Platform,
} from 'react-native';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useFolders } from '@/hooks/useFolders';
import { GmailLabel } from '@/types/folder';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { buildFolderListItems, FolderListItem } from '@/utils/folder-list';
import { createLabelErrorMessage, getNewLabelName, isLabelNameTaken } from '@/utils/new-label';
import type { LabelStates } from '@/utils/add-label';
import { useActionButtonColors } from '@/hooks/use-tint-contrast';

interface FolderSelectionModalProps {
  visible: boolean;
  onClose: () => void;
  onSelectFolder: (folder: GmailLabel) => void;
  currentFolderId?: string;
  title?: string;
  /** Limits which folders are listed. Pass a stable function. */
  folderFilter?: (folder: GmailLabel) => boolean;
  /** Offers to create a label named after the search text, then selects it. */
  canCreateLabel?: boolean;
  /** Labels already on the emails. They are ticked and listed first, for picking labels to add or remove. */
  labelStates?: LabelStates;
}

const MIN_COLUMN_WIDTH = 240;
const COLUMN_GAP = 12;

const FolderSelectionModal: React.FC<FolderSelectionModalProps> = ({
  visible,
  onClose,
  onSelectFolder,
  currentFolderId,
  title = 'Select Folder',
  folderFilter,
  canCreateLabel = false,
  labelStates,
}) => {
  const { folders: allFolders, recentFolders, loading, error, loadFolders, createFolder, addToRecentFolders } = useFolders();
  const folders = useMemo(
    () => (folderFilter ? allFolders.filter(folderFilter) : allFolders),
    [allFolders, folderFilter]
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  // Changes when the picker closes, so a label that arrives late doesn't move any emails.
  const openCountRef = useRef(0);
  // The open count of the request in progress. State alone would let a fast second tap through.
  const creatingForRef = useRef<number | null>(null);
  const newLabelName = useMemo(
    () => (canCreateLabel ? getNewLabelName(searchQuery, allFolders) : null),
    [canCreateLabel, searchQuery, allFolders]
  );
  const filteredFolders = useMemo(() => {
    const query = searchQuery.toLowerCase();
    return query ? folders.filter(folder => folder.name.toLowerCase().includes(query)) : folders;
  }, [folders, searchQuery]);
  const { width } = useWindowDimensions();
  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const separatorColor = useThemeColor({}, 'separator');
  const errorColor = useThemeColor({}, 'error');
  const errorBackgroundColor = useThemeColor({}, 'errorBackground');
  const selectionColor = useThemeColor({}, 'selection');
  const { tintColor, actionButtonBackground, actionButtonText } = useActionButtonColors();

  const availableWidth = width - 32;
  const columnCount = availableWidth >= MIN_COLUMN_WIDTH * 2 + COLUMN_GAP ? 2 : 1;
  const columnWidth = columnCount === 2
    ? (availableWidth - COLUMN_GAP) / 2
    : availableWidth;

  useEffect(() => {
    if (visible) {
      loadFolders();
    } else {
      setSearchQuery('');
      setCreateError(null);
      setIsCreating(false);
    }
    return () => {
      openCountRef.current += 1;
    };
  }, [visible]);

  const listItems = useMemo(() => (
    buildFolderListItems({
      folders,
      recentFolderIds: recentFolders.map(folder => folder.id),
      filteredFolders,
      searchQuery,
      columnCount,
      recentLimit: 10,
      appliedLabelIds: labelStates && Object.keys(labelStates),
    })
  ), [labelStates, filteredFolders, folders, recentFolders, searchQuery, columnCount]);

  const handleSelectFolder = (folder: GmailLabel) => {
    // Removing a label isn't a sign that it will be picked again soon.
    if (labelStates?.[folder.id] !== 'all') addToRecentFolders(folder);
    onSelectFolder(folder);
    handleClose();
  };

  const handleClose = () => {
    openCountRef.current += 1;
    onClose();
  };

  const handleSearchChange = (text: string) => {
    setSearchQuery(text);
    setCreateError(null);
  };

  const handleCreateLabel = async (name: string) => {
    const openCount = openCountRef.current;
    if (creatingForRef.current === openCount) return;
    creatingForRef.current = openCount;
    const isStillOpen = () => openCountRef.current === openCount;
    setIsCreating(true);
    setCreateError(null);
    try {
      const label = await createFolder(name);
      if (isStillOpen()) handleSelectFolder(label);
    } catch (err) {
      if (!isStillOpen()) return;
      const message = createLabelErrorMessage(err, name);
      setCreateError(message);
      // iOS has no live regions, so VoiceOver has to be told.
      if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(message);
      // The label was probably made elsewhere since the list loaded, so show it.
      if (isLabelNameTaken(err)) loadFolders();
    } finally {
      if (isStillOpen()) {
        creatingForRef.current = null;
        setIsCreating(false);
      }
    }
  };

  const renderFolderItem = (folder: GmailLabel, iconName: 'tag' | 'clock' | 'folder') => {
    const labelState = labelStates?.[folder.id];
    const isSelected = currentFolderId === folder.id || labelState === 'all';

    return (
      <TouchableOpacity
        style={[
          styles.folderItem,
          columnCount > 1 && styles.folderItemColumn,
          columnCount > 1 && { width: columnWidth },
          { backgroundColor: isSelected ? selectionColor : backgroundColor },
        ]}
        onPress={() => handleSelectFolder(folder)}
        disabled={isCreating}
        {...(labelStates && {
          role: 'checkbox' as const,
          'aria-checked': labelState === 'some' ? ('mixed' as const) : labelState === 'all',
          'aria-label': folder.name,
        })}
      >
        <View style={styles.folderIcon}>
          <IconSymbol name={iconName} size={20} color={textColor} />
        </View>
        <ThemedText style={styles.folderName}>{folder.name}</ThemedText>
        {isSelected && (
          <IconSymbol name="checkmark" size={20} color={tintColor} />
        )}
        {labelState === 'some' && (
          <IconSymbol name="minus" size={20} color={tintColor} />
        )}
      </TouchableOpacity>
    );
  };

  const renderListItem = ({ item }: { item: FolderListItem }) => {
    if (item.type === 'header') {
      return (
        <View
          style={[
            styles.sectionHeaderRow,
            { width: availableWidth },
            columnCount > 1 && styles.sectionHeaderFull,
          ]}
        >
          <ThemedText style={styles.sectionTitle}>{item.title}</ThemedText>
        </View>
      );
    }

    if (item.type === 'spacer') {
      return <View style={[styles.spacerItem, columnCount > 1 && { width: columnWidth }]} />;
    }

    return renderFolderItem(item.folder, item.icon);
  };

  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={handleClose}
    >
      <Pressable style={styles.overlay} onPress={handleClose}>
        <Pressable style={[styles.modalContainer, { backgroundColor }]} onPress={() => {}}>
          <ThemedView style={[styles.header, { borderBottomColor: separatorColor }]}>
            <ThemedText type="title" style={styles.title}>{title}</ThemedText>
            <TouchableOpacity onPress={handleClose} style={styles.closeButton}>
              <IconSymbol name="xmark" size={24} color={textColor} />
            </TouchableOpacity>
          </ThemedView>

          <View style={[styles.searchContainer, { borderColor: separatorColor }]}>
            <IconSymbol name="magnifyingglass" size={20} color={textColor + '80'} style={styles.searchIcon} />
            <TextInput
              style={[
                styles.searchInput,
                {
                  backgroundColor,
                  color: textColor,
                },
              ]}
              placeholder="Search folders..."
              placeholderTextColor={textColor + '80'}
              value={searchQuery}
              onChangeText={handleSearchChange}
              editable={!isCreating}
            />
          </View>

          {createError && (
            <ThemedView
              style={[styles.errorContainer, { backgroundColor: errorBackgroundColor }]}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              <ThemedText style={[styles.errorText, { color: errorColor }]} selectable>
                {createError}
              </ThemedText>
            </ThemedView>
          )}

          {newLabelName && !loading && !error && (
            <TouchableOpacity
              style={[styles.newLabelButton, { borderColor: tintColor }]}
              onPress={() => handleCreateLabel(newLabelName)}
              disabled={isCreating}
              accessibilityRole="button"
              accessibilityLabel={
                isCreating ? `Creating label ${newLabelName}` : `Create label ${newLabelName} and move`
              }
              accessibilityState={{ disabled: isCreating, busy: isCreating }}
            >
              <View style={styles.folderIcon}>
                {isCreating ? (
                  <ActivityIndicator size="small" color={tintColor} />
                ) : (
                  <IconSymbol name="plus" size={20} color={tintColor} />
                )}
              </View>
              <ThemedText style={[styles.folderName, { color: tintColor }]} numberOfLines={2}>
                {isCreating ? `Creating "${newLabelName}"...` : `New label "${newLabelName}"`}
              </ThemedText>
            </TouchableOpacity>
          )}

          {error ? (
            <ThemedView style={[styles.errorContainer, { backgroundColor: errorBackgroundColor }]}>
              <ThemedText style={[styles.errorText, { color: errorColor }]} selectable>
                {error}
              </ThemedText>
              <TouchableOpacity
                style={[styles.retryButton, { backgroundColor: actionButtonBackground }]}
                onPress={loadFolders}
              >
                <ThemedText style={[styles.retryButtonText, { color: actionButtonText }]}>
                  Retry
                </ThemedText>
              </TouchableOpacity>
            </ThemedView>
          ) : loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color={tintColor} />
              <ThemedText>Loading folders...</ThemedText>
            </View>
          ) : (
            <FlatList
              data={listItems}
              renderItem={renderListItem}
              ListEmptyComponent={<ThemedText style={styles.emptyText}>No folders found</ThemedText>}
              keyExtractor={(item) =>
                item.type === 'header'
                  ? `header-${item.id}`
                  : item.type === 'spacer'
                    ? `spacer-${item.id}`
                    : `folder-${item.id}`
              }
              key={`folders-${columnCount}`}
              numColumns={columnCount}
              columnWrapperStyle={columnCount > 1 ? styles.columnWrapper : undefined}
              showsVerticalScrollIndicator={false}
              style={styles.folderList}
            />
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    flex: 1,
    maxHeight: '80%',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  title: {
    fontSize: 18,
  },
  closeButton: {
    padding: 4,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    padding: 0,
  },
  folderList: {
    flex: 1,
  },
  columnWrapper: {
    justifyContent: 'space-between',
  },
  sectionHeaderRow: {
    marginTop: 4,
    marginBottom: 8,
  },
  sectionHeaderFull: {
    flexBasis: '100%',
    alignSelf: 'flex-start',
  },
  spacerItem: {
    height: 0,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    paddingLeft: 8,
  },
  folderItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    marginBottom: 4,
  },
  newLabelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 12,
  },
  folderItemColumn: {
    marginBottom: 8,
  },
  folderIcon: {
    marginRight: 12,
  },
  folderName: {
    flex: 1,
    fontSize: 16,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 32,
  },
  errorContainer: {
    padding: 16,
    borderRadius: 8,
    marginBottom: 16,
  },
  emptyText: {
    textAlign: 'center',
    paddingVertical: 32,
  },
  errorText: {
    textAlign: 'center',
  },
  retryButton: {
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    alignSelf: 'center',
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
});

export default FolderSelectionModal;
