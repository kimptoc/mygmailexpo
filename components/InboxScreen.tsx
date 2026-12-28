import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  RefreshControl,
  Pressable,
  TouchableOpacity,
  TextInput,
  useWindowDimensions,
  Animated,
  Easing,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@/contexts/AuthContext';
import { ThemedText } from '@/components/themed-text';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useToast } from '@/contexts/ToastContext';
import { useGmailApi, BatchProgress } from '@/services/gmailApi';
import { throwIfAnyFailed } from '@/services/gmailApiAuth';
import { GmailLabel } from '@/types/folder';
import { Email, EmailListState } from '@/types/gmail';
import { EmailItem } from '@/components/EmailItem';
import { IconSymbol } from '@/components/ui/icon-symbol';
import FolderSelectionModal from '@/components/FolderSelectionModal';
import BatchErrorModal from '@/components/BatchErrorModal';
import ComposeEmailModal from '@/components/ComposeEmailModal';
import { useActionButtonColors } from '@/hooks/use-tint-contrast';

import { useCurrentDay } from '@/hooks/useCurrentDay';
import { useEmailSelection } from '@/hooks/useEmailSelection';
import { useMarkInteractive } from '@/hooks/useMarkInteractive';
import { ALL_MAIL_ID, getEmailsAction } from '@/utils/folder-actions';
import { filterEmails } from '@/utils/email-filter';
import { reportFailure } from '@/utils/report-failure';
import { applyMoveToResults, getMoveChanges, undoLabelChanges } from '@/utils/search-results';
import {
  canAddLabel,
  getIdsWithLabel,
  getIdsWithoutLabel,
  getLabelStates,
  labelChangedMessage,
  labelUnchangedMessage,
  STARRED_LABEL_ID,
  UNREAD_LABEL_ID,
  withLabel,
  withoutLabel,
} from '@/utils/add-label';

import { EmailItemSkeleton } from '@/components/EmailItemSkeleton';

export function InboxScreen() {
  const { authState, signIn, signOut, getAccessToken } = useAuth();
  const { width } = useWindowDimensions();
  const isLargeScreen = width > 600;
  const currentDay = useCurrentDay();
  const iconSize = isLargeScreen ? 28 : 22;
  const { 
    getEmailsByLabel, 
    getLabels, 
    moveEmailsToLabel,
    removeLabelFromEmails,
    addLabelsToEmails,
    changeLabels
  } = useGmailApi();
  const { showToast, showUndoToast, triggerRefresh, onRefresh } = useToast();
  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const separatorColor = useThemeColor({}, 'separator');
  const { tintColor, actionButtonBackground, actionButtonText, isTintWhite } = useActionButtonColors();
  const selectionHeaderBackground = isTintWhite ? separatorColor : tintColor;
  const selectionHeaderText = isTintWhite ? textColor : backgroundColor;

  const {
    selectedIds,
    isSelectionMode,
    toggleSelection,
    clearSelection,
    enterSelectionMode,
    selectionCount,
    selectAll,
    keepSelected,
  } = useEmailSelection();

  const [emailState, setEmailState] = useState<EmailListState>({
    emails: [],
    isLoading: true,
    error: undefined,
    nextPageToken: undefined,
  });
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [currentFolder, setCurrentFolder] = useState<GmailLabel | null>(null);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [isPickingLabels, setIsPickingLabels] = useState(false);
  const [showErrorModal, setShowErrorModal] = useState(false);
  const [batchErrorDetails, setBatchErrorDetails] = useState<{
    succeededCount: number;
    failedItems: { id: string, subject?: string, error: string }[];
    action: 'remove' | 'move' | 'add-label' | 'take-off-label';
    targetLabelId?: string;
  } | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const [labelsMap, setLabelsMap] = useState<Record<string, GmailLabel>>({});
  const [showComposeModal, setShowComposeModal] = useState(false);
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  // The submitted search. While it is set, the list shows its results instead of the current folder.
  const [activeSearch, setActiveSearch] = useState<{ query: string } | null>(null);
  const latestLoadRef = useRef(0);
  const [filterLabel, setFilterLabel] = useState<GmailLabel | null>(null);
  const [showLabelFilterModal, setShowLabelFilterModal] = useState(false);
  const progressAnimation = useRef(new Animated.Value(0)).current;

  useMarkInteractive(!emailState.isLoading);

  // A reload can drop selected emails; acting on ones that aren't shown would be a surprise.
  useEffect(() => {
    keepSelected(emailState.emails.map(email => email.id));
  }, [emailState.emails, keepSelected]);

  const userEmail = authState.status === 'authenticated' ? authState.userEmail : '';
  const folderId = activeSearch ? ALL_MAIL_ID : currentFolder?.id ?? 'INBOX';
  // Gmail applies the label filter to a search, so that it covers more than the loaded results.
  const searchLabelId = activeSearch ? filterLabel?.id : undefined;
  const listSource = useMemo(
    () => activeSearch
      ? { labelId: searchLabelId ?? ALL_MAIL_ID, searchQuery: activeSearch.query }
      : { labelId: currentFolder?.id ?? 'INBOX', searchQuery: undefined },
    [activeSearch, searchLabelId, currentFolder]
  );
  // Text matching is only for folders: Gmail searches like from:bob don't appear in the email's text.
  const visibleEmails = useMemo(
    () => filterEmails(emailState.emails, {
      labelId: filterLabel?.id,
      searchQuery: activeSearch ? '' : searchQuery,
    }),
    [emailState.emails, filterLabel?.id, searchQuery, activeSearch]
  );
  const isFilterActive = !!filterLabel || !!activeSearch || searchQuery.trim().length > 0;
  const canSubmitSearch = searchQuery.trim().length > 0 && searchQuery.trim() !== activeSearch?.query;
  const listTitle = activeSearch ? 'Search results' : currentFolder?.name ?? 'Inbox';
  const progressRatio =
    actionLoading && batchProgress && batchProgress.total > 0
      ? batchProgress.processed / batchProgress.total
      : 0;

  useEffect(() => {
    Animated.timing(progressAnimation, {
      toValue: progressRatio,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progressAnimation, progressRatio]);

  const loadLabels = useCallback(async () => {
    try {
      const labels = await getLabels();
      const map: Record<string, GmailLabel> = {};
      labels.forEach(label => {
        map[label.id] = label;
      });
      setLabelsMap(map);
    } catch (error) {
      console.error('Error loading labels map:', error);
      reportFailure('Load labels', error);
    }
  }, [getLabels]);

  const loadEmails = useCallback(async (refresh = false) => {
    const accessToken = getAccessToken();
    if (!accessToken) return;

    // Anything still loading is for an older list, so its result is dropped.
    const loadId = ++latestLoadRef.current;
    setIsLoadingMore(false);
    if (refresh) {
      setIsRefreshing(true);
    } else {
      setEmailState((prev) => ({ ...prev, isLoading: true }));
    }

    try {
      const result = await getEmailsByLabel(listSource.labelId, 20, undefined, listSource.searchQuery);
      if (loadId !== latestLoadRef.current) return;

      setEmailState({
        emails: result.emails,
        isLoading: false,
        error: undefined,
        nextPageToken: result.nextPageToken,
      });
    } catch (error) {
      reportFailure(listSource.searchQuery ? 'Search emails' : 'Load emails', error);
      if (loadId !== latestLoadRef.current) return;
      setEmailState({
        emails: [],
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to load emails',
        nextPageToken: undefined,
      });
    } finally {
      if (loadId === latestLoadRef.current) setIsRefreshing(false);
    }
  }, [getAccessToken, getEmailsByLabel, listSource]);

  const loadMoreEmails = useCallback(async () => {
    if (isLoadingMore || isRefreshing || emailState.isLoading || !emailState.nextPageToken) return;

    const accessToken = getAccessToken();
    if (!accessToken) return;

    const loadId = latestLoadRef.current;
    setIsLoadingMore(true);
    try {
      const result = await getEmailsByLabel(
        listSource.labelId,
        20,
        emailState.nextPageToken,
        listSource.searchQuery
      );
      if (loadId !== latestLoadRef.current) return;

      setEmailState((prev) => ({
        ...prev,
        emails: [...prev.emails, ...result.emails],
        nextPageToken: result.nextPageToken,
      }));
    } catch (error) {
      console.error('Error loading more emails:', error);
      reportFailure('Load more emails', error);
    } finally {
      if (loadId === latestLoadRef.current) setIsLoadingMore(false);
    }
  }, [getAccessToken, getEmailsByLabel, listSource, emailState.nextPageToken, emailState.isLoading, isLoadingMore, isRefreshing]);

  // Also reloads when the folder or search changes, because loadEmails does.
  useFocusEffect(
    useCallback(() => {
      loadLabels();
      loadEmails();
    }, [loadLabels, loadEmails])
  );

  // The list reloads by itself; this keeps the old emails from showing under the new heading.
  const clearList = useCallback(() => {
    clearSelection();
    setEmailState({ emails: [], isLoading: true, error: undefined, nextPageToken: undefined });
  }, [clearSelection]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
    if (!activeSearch) return;
    setActiveSearch(null);
    clearList();
  }, [activeSearch, clearList]);

  const handleSubmitSearch = useCallback(() => {
    const query = searchQuery.trim();
    if (!query) {
      handleClearSearch();
      return;
    }
    setActiveSearch({ query });
    clearList();
  }, [searchQuery, handleClearSearch, clearList]);

  const handleEmailPress = useCallback((email: Email) => {
    if (isSelectionMode) {
      toggleSelection(email.id);
    } else {
      router.push(`/email/${email.id}?subject=${encodeURIComponent(email.subject)}&folderId=${encodeURIComponent(folderId)}`);
    }
  }, [isSelectionMode, toggleSelection, folderId]);

  const handleEmailLongPress = useCallback((email: Email) => {
    if (!isSelectionMode) {
      enterSelectionMode(email.id);
    }
  }, [isSelectionMode, enterSelectionMode]);

  const handleRefresh = useCallback(() => {
    loadEmails(true);
    loadLabels();
  }, [loadEmails, loadLabels]);

  useEffect(() => {
    return onRefresh(handleRefresh);
  }, [handleRefresh]);

  const handleSelectAll = useCallback(() => {
    const allIds = visibleEmails.map(e => e.id);
    const allSelected = selectedIds.size === visibleEmails.length && visibleEmails.length > 0;
    if (allSelected) {
      clearSelection();
    } else {
      selectAll(allIds);
    }
  }, [visibleEmails, selectedIds.size, selectAll, clearSelection]);

  // Another list may have been opened while the emails were changing. If so, reload that one instead.
  const updateListedEmails = useCallback((loadId: number, update: (emails: Email[]) => Email[]) => {
    if (loadId === latestLoadRef.current) {
      // Drops a reload that began before the change, as it could bring the old list back.
      latestLoadRef.current += 1;
      setIsRefreshing(false);
      setIsLoadingMore(false);
      setEmailState(prev => ({ ...prev, isLoading: false, emails: update(prev.emails) }));
    } else {
      triggerRefresh();
    }
  }, [triggerRefresh]);

  const handleRemoveLabelBatch = useCallback(async (idsToProcess?: string[]) => {
    const loadId = latestLoadRef.current;
    setActionLoading(true);
    const ids = Array.isArray(idsToProcess) ? idsToProcess : Array.from(selectedIds);
    const sourceFolderId = currentFolder?.id ?? 'INBOX';
    setBatchProgress({
      processed: 0,
      total: ids.length,
      succeeded: 0,
      failed: 0,
    });
    try {
      const result = await removeLabelFromEmails(ids, sourceFolderId, (progress) => {
        setBatchProgress(progress);
      });
      if (result.failed.length > 0) {
        reportFailure('Archive or remove label', result.failed[0]);
        setBatchErrorDetails({
          succeededCount: result.succeeded.length,
          failedItems: result.failed.map(f => ({
            ...f,
            subject: emailState.emails.find(e => e.id === f.id)?.subject,
          })),
          action: 'remove',
        });
        setShowErrorModal(true);
      } else {
        const count = result.succeeded.length;
        const message = sourceFolderId === 'INBOX'
          ? `${count} email(s) archived`
          : `${count} email(s) removed`;
        showUndoToast(
          message,
          {
            id: `remove-label-batch-${Date.now()}`,
            label: 'Undo',
            undo: async () => {
              try {
                throwIfAnyFailed(await addLabelsToEmails(ids, [sourceFolderId]));
              } catch (err) {
                console.error('Error undoing label removal:', err);
                throw err;
              }
            }
          }
        );
      }

      const succeededIds = new Set(result.succeeded);
      updateListedEmails(loadId, emails => emails.filter(e => !succeededIds.has(e.id)));
      clearSelection();
      loadLabels();

    } catch (error: any) {
      console.error('Error removing labels:', error);
      reportFailure('Archive or remove label', error);
      showToast(error.message || 'Failed to remove labels', 'error');
    } finally {
      setActionLoading(false);
      setBatchProgress(null);
    }
  }, [selectedIds, currentFolder, removeLabelFromEmails, addLabelsToEmails, moveEmailsToLabel, clearSelection, loadLabels, showToast, showUndoToast, updateListedEmails, emailState.emails]);

  const handleMoveToFolder = useCallback(async (targetLabelId: string, idsToProcess?: string[]) => {
    const loadId = latestLoadRef.current;
    const ids = Array.isArray(idsToProcess) ? idsToProcess : Array.from(selectedIds);
    const sourceFolderId = currentFolder?.id || 'INBOX';
    // Search results can each be in a different folder.
    const listedEmails = emailState.emails.filter(e => ids.includes(e.id));
    const searchChanges = activeSearch ? getMoveChanges(listedEmails, targetLabelId) : null;
    if (searchChanges?.length === 0) {
      showToast(listedEmails.length > 0
        ? `${listedEmails.length} email(s) already in this folder`
        : 'These emails are no longer in the results');
      clearSelection();
      return;
    }
    setActionLoading(true);
    setBatchProgress({
      processed: 0,
      total: searchChanges?.length ?? ids.length,
      succeeded: 0,
      failed: 0,
    });
    try {
      const result = searchChanges
        ? await changeLabels(searchChanges, setBatchProgress)
        : await moveEmailsToLabel(ids, targetLabelId, sourceFolderId, setBatchProgress);

      if (result.failed.length > 0) {
        reportFailure('Move email', result.failed[0]);
        setBatchErrorDetails({
          succeededCount: result.succeeded.length,
          failedItems: result.failed.map(f => ({
            ...f,
            subject: emailState.emails.find(e => e.id === f.id)?.subject,
          })),
          action: 'move',
          targetLabelId: targetLabelId,
        });
        setShowErrorModal(true);
      } else {
        const count = result.succeeded.length;
        showUndoToast(
          `${count} email(s) moved`,
          {
            id: `move-batch-${Date.now()}`,
            label: 'Undo',
            undo: async () => {
              try {
                throwIfAnyFailed(searchChanges
                  ? await changeLabels(undoLabelChanges(searchChanges))
                  : await moveEmailsToLabel(ids, sourceFolderId, targetLabelId));
              } catch (err) {
                console.error('Error undoing email move:', err);
                throw err;
              }
            }
          }
        );
      }

      const succeededIds = new Set(result.succeeded);
      updateListedEmails(loadId, emails => searchChanges
        ? applyMoveToResults(emails, searchChanges, result.succeeded, activeSearch?.query ?? '')
        : emails.filter(e => !succeededIds.has(e.id)));
      clearSelection();
      loadLabels();

    } catch (error: any) {
      console.error('Error moving emails:', error);
      reportFailure('Move email', error);
      showToast(error.message || 'Failed to move emails', 'error');
    } finally {
      setActionLoading(false);
      setBatchProgress(null);
    }
  }, [selectedIds, moveEmailsToLabel, changeLabels, activeSearch, currentFolder, clearSelection, loadLabels, showToast, showUndoToast, updateListedEmails, emailState.emails]);

  // Adds or takes off a label while the emails stay in the list.
  const handleSetLabel = useCallback(async (targetLabelId: string, add: boolean, idsToProcess?: string[]) => {
    setActionLoading(true);
    const ids = idsToProcess ?? Array.from(selectedIds);
    const changedIds = (add ? getIdsWithoutLabel : getIdsWithLabel)(emailState.emails, ids, targetLabelId);
    const applyChange = add ? withLabel : withoutLabel;
    const revertChange = add ? withoutLabel : withLabel;
    setBatchProgress({
      processed: 0,
      total: ids.length,
      succeeded: 0,
      failed: 0,
    });
    try {
      const result = add
        ? await addLabelsToEmails(ids, [targetLabelId], setBatchProgress)
        : await removeLabelFromEmails(ids, targetLabelId, setBatchProgress);

      if (result.failed.length > 0) {
        reportFailure('Change label', result.failed[0]);
        setBatchErrorDetails({
          succeededCount: result.succeeded.length,
          failedItems: result.failed.map(f => ({
            ...f,
            subject: emailState.emails.find(e => e.id === f.id)?.subject,
          })),
          action: add ? 'add-label' : 'take-off-label',
          targetLabelId,
        });
        setShowErrorModal(true);
      } else if (changedIds.length === 0) {
        showToast(labelUnchangedMessage(targetLabelId, add, ids.length));
      } else {
        showUndoToast(
          labelChangedMessage(targetLabelId, add, changedIds.length),
          {
            id: `set-label-batch-${Date.now()}`,
            label: 'Undo',
            undo: async () => {
              const undoResult = add
                ? await removeLabelFromEmails(changedIds, targetLabelId)
                : await addLabelsToEmails(changedIds, [targetLabelId]);
              if (undoResult.failed.length > 0) {
                // The list only reloads after a full undo, so show what did change.
                const undoneIds = new Set(undoResult.succeeded);
                setEmailState(prev => ({
                  ...prev,
                  emails: prev.emails.map(e => (undoneIds.has(e.id) ? revertChange(e, targetLabelId) : e)),
                }));
                throw new Error(`Failed to undo for ${undoResult.failed.length} email(s)`);
              }
            }
          }
        );
      }

      const succeededIds = new Set(result.succeeded);
      setEmailState(prev => ({
        ...prev,
        emails: prev.emails.map(e => (succeededIds.has(e.id) ? applyChange(e, targetLabelId) : e)),
      }));
      clearSelection();
      loadLabels();

    } catch (error: any) {
      console.error('Error changing label:', error);
      reportFailure('Change label', error);
      showToast(error.message || 'Failed to update emails', 'error');
    } finally {
      setActionLoading(false);
      setBatchProgress(null);
    }
  }, [selectedIds, addLabelsToEmails, removeLabelFromEmails, clearSelection, loadLabels, showToast, showUndoToast, emailState.emails]);

  const handleRetryBatch = () => {
    if (!batchErrorDetails) return;
    
    const failedIds = batchErrorDetails.failedItems.map(item => item.id);
    setShowErrorModal(false);
    
    if (batchErrorDetails.action === 'remove') {
      // Pass the failed IDs to the same handler
      handleRemoveLabelBatch(failedIds);
    } else if (batchErrorDetails.action === 'move' && batchErrorDetails.targetLabelId) {
      handleMoveToFolder(batchErrorDetails.targetLabelId, failedIds);
    } else if (batchErrorDetails.targetLabelId) {
      handleSetLabel(batchErrorDetails.targetLabelId, batchErrorDetails.action === 'add-label', failedIds);
    }
    // Still clear the original selection after retrying
    clearSelection();
    setBatchErrorDetails(null);
  };

  const openFolderModal = (pickingLabels: boolean) => {
    setIsPickingLabels(pickingLabels);
    setShowFolderModal(true);
  };

  const selectedLabelStates = useMemo(
    () => getLabelStates(emailState.emails.filter(email => selectedIds.has(email.id))),
    [emailState.emails, selectedIds]
  );

  const handleSelectFolder = useCallback((folder: GmailLabel) => {
    if (isPickingLabels) {
      const add = selectedLabelStates[folder.id] !== 'all';
      if (!add && folder.id === folderId) {
        // Without this folder's label, the emails leave the list.
        handleRemoveLabelBatch();
      } else {
        handleSetLabel(folder.id, add);
      }
      setShowFolderModal(false);
    } else if (isSelectionMode) {
      // Move selected emails to this folder
      handleMoveToFolder(folder.id);
      setShowFolderModal(false);
    } else {
      setCurrentFolder(folder);
      setFilterLabel(null);
      handleClearSearch();
      setShowFilterBar(false);
    }
  }, [isPickingLabels, selectedLabelStates, folderId, isSelectionMode, handleClearSearch, handleMoveToFolder, handleRemoveLabelBatch, handleSetLabel]);

  const handleSelectFilterLabel = useCallback((label: GmailLabel) => {
    setFilterLabel(label);
    setShowLabelFilterModal(false);
    // Choosing the same label again doesn't reload the list, so it must stay.
    if (activeSearch && label.id !== filterLabel?.id) clearList();
  }, [activeSearch, filterLabel?.id, clearList]);

  const handleClearFilterLabel = useCallback(() => {
    setFilterLabel(null);
    if (activeSearch) clearList();
  }, [activeSearch, clearList]);

  const selectionAction = getEmailsAction(
    folderId,
    emailState.emails.filter(email => selectedIds.has(email.id))
  );
  const allSelectedStarred =
    getIdsWithoutLabel(emailState.emails, Array.from(selectedIds), STARRED_LABEL_ID).length === 0;

  const renderEmail = useCallback(
    ({ item }: { item: Email }) => (
      <EmailItem 
        email={item} 
        currentDay={currentDay}
        onPress={() => handleEmailPress(item)} 
        onLongPress={() => handleEmailLongPress(item)}
        onAvatarPress={() => toggleSelection(item.id)}
        isSelected={selectedIds.has(item.id)}
        isSelectionMode={isSelectionMode}
        labels={labelsMap}
        currentFolderId={folderId}
      />
    ),
    [handleEmailPress, handleEmailLongPress, toggleSelection, selectedIds, isSelectionMode, labelsMap, folderId, currentDay]
  );

  const renderFooter = useCallback(() => {
    if (!emailState.nextPageToken) return null;

    return (
      <View style={styles.footer}>
        {isLoadingMore ? (
          <ActivityIndicator color={tintColor} />
        ) : (
          <Pressable
            style={[styles.loadMoreButton, { borderColor: tintColor }]}
            onPress={loadMoreEmails}
          >
            <Text style={[styles.loadMoreText, { color: tintColor }]}>Load More</Text>
          </Pressable>
        )}
      </View>
    );
  }, [emailState.nextPageToken, isLoadingMore, loadMoreEmails, tintColor]);

  const renderEmpty = useCallback(() => {
    if (emailState.isLoading) return null;

    if (activeSearch || (isFilterActive && emailState.emails.length > 0)) {
      return (
        <View style={styles.emptyContainer}>
          <IconSymbol name="magnifyingglass" size={64} color={textColor + '40'} />
          <Text style={[styles.emptyText, { color: textColor + '80' }]}>
            {activeSearch ? 'No emails match your search' : 'No loaded emails match your filter'}
          </Text>
        </View>
      );
    }

    return (
      <View style={styles.emptyContainer}>
        <IconSymbol name="tray.fill" size={64} color={textColor + '40'} />
        <Text style={[styles.emptyText, { color: textColor + '80' }]}>
          {currentFolder ? `No emails in ${currentFolder.name}` : 'Your inbox is empty'}
        </Text>
      </View>
    );
  }, [emailState.isLoading, emailState.emails.length, isFilterActive, activeSearch, currentFolder, textColor]);

  const skeletonList = (
    <FlatList
      data={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]}
      renderItem={() => <EmailItemSkeleton />}
      keyExtractor={(item) => item.toString()}
    />
  );
  const isLoadingList = emailState.isLoading && emailState.emails.length === 0;

  // While searching, the search box stays on screen.
  if (isLoadingList && !activeSearch && !showFilterBar) {
    return (
      <View style={[styles.container, { backgroundColor }]}>
        <View style={[styles.header, { borderBottomColor: textColor + '20' }]}>
          <View style={styles.headerAccount}>
            <View style={styles.folderSelector}>
              <IconSymbol name="folder" size={20} color={tintColor} />
              <Text numberOfLines={1} style={[styles.headerTitle, { color: textColor }]}>
                {currentFolder ? currentFolder.name : 'Inbox'}
              </Text>
            </View>
            <Text numberOfLines={1} style={[styles.headerSubtitle, { color: textColor + '80' }]}>
              {userEmail}
            </Text>
          </View>
        </View>
        {skeletonList}
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <FolderSelectionModal
        visible={showFolderModal}
        onClose={() => setShowFolderModal(false)}
        onSelectFolder={handleSelectFolder}
        currentFolderId={isPickingLabels || activeSearch ? undefined : currentFolder?.id}
        title={isPickingLabels ? 'Labels' : undefined}
        folderFilter={isPickingLabels ? canAddLabel : undefined}
        canCreateLabel={isSelectionMode && !isPickingLabels}
        labelStates={isPickingLabels ? selectedLabelStates : undefined}
      />
      <FolderSelectionModal
        visible={showLabelFilterModal}
        onClose={() => setShowLabelFilterModal(false)}
        onSelectFolder={handleSelectFilterLabel}
        currentFolderId={filterLabel?.id}
        title="Filter by Label"
      />
      <ComposeEmailModal
        visible={showComposeModal}
        onClose={() => setShowComposeModal(false)}
        fromEmail={userEmail}
      />
      {batchErrorDetails && (
        <BatchErrorModal
          visible={showErrorModal}
          onClose={() => setShowErrorModal(false)}
          succeededCount={batchErrorDetails.succeededCount}
          failedItems={batchErrorDetails.failedItems}
          onRetry={handleRetryBatch}
        />
      )}

      {/* Header */}
      {isSelectionMode ? (
        <>
          <View style={[styles.header, styles.selectionHeader, { backgroundColor: selectionHeaderBackground }]}>
            <View style={styles.headerLeft}>
              <TouchableOpacity onPress={clearSelection} style={styles.selectionActionButton}>
                <IconSymbol name="xmark" size={iconSize} color={selectionHeaderText} />
              </TouchableOpacity>
              <Text style={[styles.headerTitle, { color: selectionHeaderText, fontSize: 20 }]}>
                {selectionCount}
              </Text>
            </View>
            <View style={styles.headerActions}>
              {actionLoading ? (
                <ActivityIndicator color={selectionHeaderText} style={{ marginRight: 16 }} />
              ) : (
                <>
                  {selectionAction === 'archive' && (
                    <TouchableOpacity
                      onPress={() => activeSearch ? handleSetLabel('INBOX', false) : handleRemoveLabelBatch()}
                      style={styles.selectionActionButton}
                      accessibilityLabel="Archive"
                    >
                      <IconSymbol name="archivebox" size={iconSize} color={selectionHeaderText} />
                    </TouchableOpacity>
                  )}
                  {selectionAction === 'remove-label' && (
                    <TouchableOpacity
                      onPress={() => handleRemoveLabelBatch()}
                      style={styles.selectionActionButton}
                      accessibilityLabel="Remove label"
                    >
                      <IconSymbol name="tag.slash" size={iconSize} color={selectionHeaderText} />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => handleSetLabel(UNREAD_LABEL_ID, true)}
                    style={styles.selectionActionButton}
                    accessibilityLabel="Mark as unread"
                  >
                    <IconSymbol name="envelope.badge" size={iconSize} color={selectionHeaderText} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleSetLabel(STARRED_LABEL_ID, !allSelectedStarred)}
                    style={styles.selectionActionButton}
                    accessibilityLabel={allSelectedStarred ? 'Unstar' : 'Star'}
                  >
                    <IconSymbol
                      name={allSelectedStarred ? 'star.fill' : 'star'}
                      size={iconSize}
                      color={selectionHeaderText}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => openFolderModal(true)}
                    style={styles.selectionActionButton}
                    accessibilityLabel="Labels"
                  >
                    <IconSymbol name="tag" size={iconSize} color={selectionHeaderText} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => openFolderModal(false)}
                    style={styles.selectionActionButton}
                    accessibilityLabel="Move to folder"
                  >
                    <IconSymbol name="folder" size={iconSize} color={selectionHeaderText} />
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
          <View style={styles.selectionBar}>
            <Pressable onPress={handleSelectAll} style={styles.selectionBarButton}>
              <IconSymbol
                name={
                  selectedIds.size === visibleEmails.length && visibleEmails.length > 0
                    ? 'checkmark.circle'
                    : 'circle'
                }
                size={iconSize}
                color={tintColor}
              />
              <Text style={[styles.selectionBarText, { color: tintColor }]}>
                Select All
              </Text>
            </Pressable>
          </View>
          {actionLoading && batchProgress && batchProgress.total > 0 && (
            <View style={styles.progressContainer}>
              <Text style={[styles.progressText, { color: textColor + 'CC' }]}>
                Processing {batchProgress.processed}/{batchProgress.total}
              </Text>
              <View style={[styles.progressTrack, { backgroundColor: separatorColor }]}>
                <Animated.View
                  style={[
                    styles.progressFill,
                    {
                      width: progressAnimation.interpolate({
                        inputRange: [0, 1],
                        outputRange: ['0%', '100%'],
                      }),
                      backgroundColor: tintColor,
                    },
                  ]}
                />
              </View>
            </View>
          )}
        </>
      ) : (
        <View style={[styles.header, { borderBottomColor: textColor + '20' }]}>
          <View style={styles.headerAccount}>
            <TouchableOpacity onPress={() => openFolderModal(false)} style={styles.folderSelectorButton}>
              <View style={styles.folderSelector}>
                <IconSymbol name={activeSearch ? 'magnifyingglass' : 'folder'} size={20} color={tintColor} />
                <Text numberOfLines={1} style={[styles.headerTitle, { color: textColor }]}>
                  {listTitle}
                </Text>
                <IconSymbol name="chevron.down" size={16} color={textColor + '80'} />
              </View>
            </TouchableOpacity>
            <Text numberOfLines={1} style={[styles.headerSubtitle, { color: textColor + '80' }]}>
              {userEmail}
            </Text>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity
              onPress={() => setShowFilterBar(prev => !prev)}
              style={styles.filterToggleButton}
              accessibilityLabel="Filter emails"
            >
              <IconSymbol
                name="magnifyingglass"
                size={22}
                color={showFilterBar || isFilterActive ? tintColor : textColor}
              />
            </TouchableOpacity>
            <Pressable
              style={[styles.signOutButton, { borderColor: tintColor }]}
              onPress={signOut}
            >
              <Text style={[styles.signOutText, { color: tintColor }]}>Sign Out</Text>
            </Pressable>
          </View>
        </View>
      )}

      {!isSelectionMode && showFilterBar && (
        <View style={[styles.filterBar, { borderBottomColor: textColor + '20' }]}>
          <View style={[styles.searchInputContainer, { borderColor: textColor + '30' }]}>
            <IconSymbol name="magnifyingglass" size={16} color={textColor + '80'} />
            <TextInput
              style={[styles.searchInput, { color: textColor }]}
              placeholder="Search all mail"
              placeholderTextColor={textColor + '80'}
              value={searchQuery}
              onChangeText={setSearchQuery}
              onSubmitEditing={handleSubmitSearch}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {(searchQuery.length > 0 || activeSearch) && (
              <TouchableOpacity onPress={handleClearSearch} hitSlop={12} accessibilityLabel="Clear search">
                <IconSymbol name="xmark.circle.fill" size={16} color={textColor + '60'} />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={[
              styles.labelFilterChip,
              { borderColor: filterLabel ? tintColor : textColor + '30' },
            ]}
            onPress={() => setShowLabelFilterModal(true)}
          >
            <IconSymbol name="tag" size={16} color={filterLabel ? tintColor : textColor + '80'} />
            <Text
              style={[styles.labelFilterText, { color: filterLabel ? tintColor : textColor + '80' }]}
              numberOfLines={1}
            >
              {filterLabel ? filterLabel.name : 'Label'}
            </Text>
            {filterLabel && (
              <Pressable onPress={handleClearFilterLabel} hitSlop={8} accessibilityLabel="Clear label filter">
                <IconSymbol name="xmark" size={14} color={tintColor} />
              </Pressable>
            )}
          </TouchableOpacity>
        </View>
      )}

      {!isSelectionMode && showFilterBar && canSubmitSearch && (
        <Pressable
          onPress={handleSubmitSearch}
          style={[styles.searchAllRow, { borderBottomColor: textColor + '20' }]}
          accessibilityRole="button"
        >
          <IconSymbol name="magnifyingglass" size={18} color={tintColor} />
          <Text style={[styles.searchAllText, { color: tintColor }]} numberOfLines={1}>
            {filterLabel ? `Search ${filterLabel.name}` : 'Search all mail'} for “{searchQuery.trim()}”
          </Text>
        </Pressable>
      )}

      {/* Email List */}
      {isLoadingList ? skeletonList : emailState.error ? (
        <View style={[styles.centered, { flex: 1 }]}>
          <IconSymbol name="exclamationmark.triangle" size={48} color={textColor} />
          <ThemedText style={styles.errorText} selectable>
            {emailState.error}
          </ThemedText>
          <Pressable
            style={[styles.retryButton, { backgroundColor: actionButtonBackground }]}
            onPress={handleRefresh}
          >
            <ThemedText style={[styles.retryButtonText, { color: actionButtonText }]}>
              Retry
            </ThemedText>
          </Pressable>
          <Pressable
            style={[styles.secondaryButton, { borderColor: tintColor }]}
            onPress={signIn}
          >
            <ThemedText style={[styles.secondaryButtonText, { color: tintColor }]}>
              Sign in again
            </ThemedText>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={visibleEmails}
          renderItem={renderEmail}
          extraData={currentDay}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={handleRefresh}
              tintColor={tintColor}
            />
          }
          ListEmptyComponent={renderEmpty}
          ListFooterComponent={renderFooter}
          onEndReached={loadMoreEmails}
          onEndReachedThreshold={0.5}
          contentContainerStyle={visibleEmails.length === 0 ? styles.emptyList : undefined}
        />
      )}
      {!isSelectionMode && (
        <Pressable
          style={[styles.fab, { backgroundColor: tintColor }]}
          onPress={() => setShowComposeModal(true)}
        >
          <IconSymbol name="paperplane.fill" size={24} color={backgroundColor} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 12,
    paddingTop: 60,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  selectionHeader: {
    alignItems: 'center',
    paddingTop: 54,
    paddingBottom: 12,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerAccount: {
    flex: 1,
    marginRight: 8,
  },
  folderSelectorButton: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  folderSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  headerTitle: {
    flexShrink: 1,
    fontSize: 24,
    fontWeight: '700',
    marginLeft: 8,
    marginRight: 6,
  },
  headerSubtitle: {
    fontSize: 13,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterToggleButton: {
    padding: 8,
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    padding: 0,
  },
  searchAllRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 44,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  searchAllText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  labelFilterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    maxWidth: 130,
    gap: 4,
  },
  labelFilterText: {
    fontSize: 13,
    fontWeight: '500',
    flexShrink: 1,
  },
  selectionActionButton: {
    padding: 12,
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  signOutText: {
    fontSize: 13,
    fontWeight: '500',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  errorText: {
    marginTop: 16,
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 16,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  retryButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  secondaryButton: {
    marginTop: 10,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  secondaryButtonText: {
    fontWeight: '600',
  },
  selectionBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  progressContainer: {
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  selectionBarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(0,0,0,0.04)',
    minHeight: 44,
  },
  selectionBarText: {
    marginLeft: 8,
    fontWeight: '600',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 6,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  emptyText: {
    marginTop: 16,
    fontSize: 16,
  },
  emptyList: {
    flexGrow: 1,
  },
  footer: {
    padding: 16,
    alignItems: 'center',
  },
  loadMoreButton: {
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  loadMoreText: {
    fontWeight: '500',
  },
});
