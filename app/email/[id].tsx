import React, { useEffect, useState, useMemo, useRef } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  type ScrollViewInstance,
  TouchableOpacity,
  Linking,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import NativeWebView from '@/components/NativeWebView';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useThemeColor } from '@/hooks/use-theme-color';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useMarkInteractive } from '@/hooks/useMarkInteractive';
import { useGmailApi } from '@/services/gmailApi';
import { throwIfAnyFailed } from '@/services/gmailApiAuth';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { EmailDetail, getFromName } from '@/types/gmail';
import { AttachmentList } from '@/components/AttachmentList';
import { LabelChip } from '@/components/LabelChip';
import FolderSelectionModal from '@/components/FolderSelectionModal';
import { useToast } from '@/contexts/ToastContext';
import { useAuth } from '@/contexts/AuthContext';
import { useActionButtonColors } from '@/hooks/use-tint-contrast';
import { ALL_MAIL_ID, getEmailsAction } from '@/utils/folder-actions';
import {
  canAddLabel,
  getLabelStates,
  isChipLabel,
  isStarred,
  STARRED_LABEL_ID,
  UNREAD_LABEL_ID,
  withLabel,
  withoutLabel,
} from '@/utils/add-label';
import { STAR_COLOR } from '@/constants/theme';
import { GmailLabel } from '@/types/folder';
import { splitTextOnUrls } from '@/utils/auto-link-urls';
import { emailLoadErrorMessage } from '@/utils/email-load-error';
import { getEmailWebViewInjectedJavaScript } from '@/utils/email-webview-script';
import { buildEmailHtml } from '@/utils/email-html';
import { reportFailure } from '@/utils/report-failure';
import { getMoveChanges, type LabelChange, undoLabelChanges } from '@/utils/search-results';
import { getGmailMessageUrl } from '@/utils/gmail-web-links';

const EmailDetailScreen = () => {
  const { id, folderId } = useLocalSearchParams<{ id: string; folderId?: string }>();
  const { showToast, showUndoToast } = useToast();
  const { width, height: windowHeight } = useWindowDimensions();
  const isLargeScreen = width > 600;
  const { signIn } = useAuth();
  const { 
    getEmailDetail, 
    markAsRead, 
    getLabels, 
    moveEmailsToLabel,
    removeLabelFromEmails,
    addLabelsToEmails,
    changeLabels
  } = useGmailApi();
  const [email, setEmail] = useState<EmailDetail | null>(null);
  const [labelsMap, setLabelsMap] = useState<Record<string, any>>({});
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [isTogglingStar, setIsTogglingStar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFolderModal, setShowFolderModal] = useState(false);
  const [isPickingLabels, setIsPickingLabels] = useState(false);
  const [webViewHeight, setWebViewHeight] = useState(windowHeight - 250);
  const [iframeHeight, setIframeHeight] = useState(300);
  const measuredHeightRef = useRef(false);
  const [isPinching, setIsPinching] = useState(false);
  const [canPanEmail, setCanPanEmail] = useState(false);
  const scrollViewRef = useRef<ScrollViewInstance | null>(null);
  const scrollOffsetRef = useRef(0);
  const pendingScrollRef = useRef<number | null>(null);
  
  const backgroundColor = useThemeColor({}, 'background');
  const textColor = useThemeColor({}, 'text');
  const separatorColor = useThemeColor({}, 'separator');
  const errorColor = useThemeColor({}, 'error');
  const { tintColor, actionButtonBackground, actionButtonText } = useActionButtonColors();
  const colorScheme = useColorScheme() ?? 'light';
  const isDark = colorScheme === 'dark';

  useMarkInteractive(!loading);

  useEffect(() => {
    if (id) {
      loadData();
    }
  }, [id]);

  // Use a window-based fallback height until the email reports its real one.
  // After that the email itself re-reports whenever its width changes.
  useEffect(() => {
    if (measuredHeightRef.current) return;
    if (Platform.OS === 'web') {
      setIframeHeight(Math.max(300, windowHeight - 250));
    } else {
      setWebViewHeight(windowHeight - 250);
    }
  }, [windowHeight]);

  // Listen for iframe height messages on web
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const handler = (event: MessageEvent) => {
      if (
        event.data?.type === 'iframeHeight' &&
        typeof event.data.height === 'number' &&
        event.data.height > 0
      ) {
        measuredHeightRef.current = true;
        setIframeHeight(event.data.height);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [detail, labels] = await Promise.all([
        getEmailDetail(id),
        getLabels()
      ]);

      const map: Record<string, any> = {};
      labels.forEach(l => map[l.id] = l);
      setLabelsMap(map);
      setEmail(detail);

      // Mark as read if it's unread
      if (detail.isUnread) {
        await markAsRead(id);
      }
    } catch (err: unknown) {
      console.error('Error loading email:', err);
      reportFailure('Load email', err);
      setError(emailLoadErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // From search results the only removal that leaves this screen is Archive.
  const sourceFolderId = !folderId || folderId === ALL_MAIL_ID ? 'INBOX' : folderId;

  const handleArchiveOrRemove = async () => {
    setActionLoading(true);
    const isArchive = sourceFolderId === 'INBOX';
    try {
      throwIfAnyFailed(await removeLabelFromEmails([id], sourceFolderId));
      showUndoToast(
        isArchive ? '1 email archived' : '1 email removed',
        {
          id: `remove-label-${id}-${Date.now()}`,
          label: 'Undo',
          undo: async () => {
            throwIfAnyFailed(await addLabelsToEmails([id], [sourceFolderId]));
          }
        }
      );
      router.back();
    } catch (err: any) {
      console.error('Error removing label:', err);
      reportFailure('Archive or remove label', err);
      showToast(err.message || (isArchive ? 'Failed to archive email' : 'Failed to remove label'), 'error');
      setActionLoading(false);
    }
  };

  const handleMoveToFolder = async (folder: any) => {
    const currentLabelId = folderId || 'INBOX';
    const targetLabelId = folder.id;
    // Gmail refuses to add and remove the same label.
    if (targetLabelId === currentLabelId) {
      showToast(`Email is already in ${folder.name}`);
      return;
    }
    setActionLoading(true);
    try {
      // Opened from search results, the email can be in any folder. Look it up again, because an
      // Undo tapped on this screen may have moved it since it loaded.
      let searchChanges: LabelChange[] | null = null;
      if (folderId === ALL_MAIL_ID) {
        const latestEmail = await getEmailDetail(id);
        setEmail(latestEmail);
        searchChanges = getMoveChanges([latestEmail], targetLabelId);
      }
      if (searchChanges?.length === 0) {
        showToast(`Email is already in ${folder.name}`);
        setActionLoading(false);
        return;
      }
      throwIfAnyFailed(searchChanges
        ? await changeLabels(searchChanges)
        : await moveEmailsToLabel([id], targetLabelId, currentLabelId));
      showUndoToast(
        '1 email moved',
        {
          id: `move-email-${id}-${Date.now()}`,
          label: 'Undo',
          undo: async () => {
            throwIfAnyFailed(searchChanges
              ? await changeLabels(undoLabelChanges(searchChanges))
              : await moveEmailsToLabel([id], currentLabelId, targetLabelId));
          }
        }
      );
      setShowFolderModal(false);
      router.back();
    } catch (err: any) {
      console.error('Error moving:', err);
      reportFailure('Move email', err);
      showToast(err.message || 'Failed to move email', 'error');
      setActionLoading(false);
    }
  };

  const handleToggleLabel = async (label: GmailLabel) => {
    if (!email) return;
    const add = !email.labelIds.includes(label.id);
    if (!add && label.id === sourceFolderId) {
      // Without this folder's label, the email leaves the list it was opened from.
      await handleArchiveOrRemove();
      return;
    }
    const setLabel = (on: boolean) =>
      on ? addLabelsToEmails([id], [label.id]) : removeLabelFromEmails([id], label.id);
    const showLabel = (on: boolean) =>
      setEmail(prev => prev && (on ? withLabel : withoutLabel)(prev, label.id));
    setActionLoading(true);
    try {
      throwIfAnyFailed(await setLabel(add));
      setLabelsMap(prev => ({ ...prev, [label.id]: label }));
      showLabel(add);
      showUndoToast(
        `Label ${label.name} ${add ? 'added' : 'removed'}`,
        {
          id: `set-label-${id}-${Date.now()}`,
          label: 'Undo',
          undo: async () => {
            throwIfAnyFailed(await setLabel(!add));
            showLabel(!add);
          }
        }
      );
    } catch (err: any) {
      console.error('Error changing label:', err);
      reportFailure('Change label', err);
      showToast(err.message || `Failed to ${add ? 'add' : 'remove'} label`, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkAsUnread = async () => {
    setActionLoading(true);
    try {
      const result = await addLabelsToEmails([id], [UNREAD_LABEL_ID]);
      throwIfAnyFailed(result);
      showUndoToast(
        '1 email marked as unread',
        {
          id: `mark-unread-${id}-${Date.now()}`,
          label: 'Undo',
          undo: async () => {
            const undoResult = await removeLabelFromEmails([id], UNREAD_LABEL_ID);
            throwIfAnyFailed(undoResult);
          }
        }
      );
      router.back();
    } catch (err: any) {
      console.error('Error marking as unread:', err);
      reportFailure('Change unread', err);
      showToast(err.message || 'Failed to mark as unread', 'error');
      setActionLoading(false);
    }
  };

  const handleToggleStar = async () => {
    if (!email) return;
    const starred = isStarred(email);
    setIsTogglingStar(true);
    try {
      const result = starred
        ? await removeLabelFromEmails([id], STARRED_LABEL_ID)
        : await addLabelsToEmails([id], [STARRED_LABEL_ID]);
      throwIfAnyFailed(result);
      setEmail(prev => prev && (starred ? withoutLabel : withLabel)(prev, STARRED_LABEL_ID));
    } catch (err: any) {
      console.error('Error changing star:', err);
      reportFailure('Change star', err);
      showToast(err.message || `Failed to ${starred ? 'unstar' : 'star'} email`, 'error');
    } finally {
      setIsTogglingStar(false);
    }
  };

  const openFolderModal = (pickingLabels: boolean) => {
    setIsPickingLabels(pickingLabels);
    setShowFolderModal(true);
  };

  const selectionAction = useMemo(
    () => getEmailsAction(folderId ?? 'INBOX', email ? [email] : []),
    [folderId, email]
  );

  const labelStates = useMemo(() => getLabelStates(email ? [email] : []), [email]);

  const handleOpenInGmail = () => {
    if (!email) return;
    Linking.openURL(getGmailMessageUrl(email.threadId));
  };

  const folderName = useMemo(() => {
    if (!folderId) return '';
    if (folderId === 'INBOX') return 'Inbox';
    if (folderId === ALL_MAIL_ID) return 'Search results';
    return labelsMap[folderId]?.name || ''; // Don't show ID if name not found yet, just empty
  }, [folderId, labelsMap]);

  const formattedDate = useMemo(() => {
    if (!email) return '';
    const date = new Date(email.receivedDate);
    return date.toLocaleString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }, [email]);

  const htmlContent = useMemo(() => {
    if (!email?.htmlBody) return null;
    const readableTextColor = isDark ? '#E8EAED' : textColor;
    const readableBgColor = isDark ? '#111418' : 'transparent';

    // Responsive wrapper plus readability + height-reporting scripts.
    return buildEmailHtml({
      htmlBody: email.htmlBody,
      textColor: readableTextColor,
      backgroundColor: readableBgColor,
      tintColor,
      isDark,
      heightChannel: Platform.OS === 'web' ? 'parent' : null,
    });
  }, [email, textColor, tintColor, isDark]);

  if (loading) {
    return (
      <ThemedView style={[styles.container, { backgroundColor, justifyContent: 'center', alignItems: 'center' }]}>
        <IconSymbol name="arrow.clockwise" size={32} color={tintColor} />
        <ThemedText style={{ marginTop: 16 }}>Loading email...</ThemedText>
      </ThemedView>
    );
  }

  if (error) {
    return (
      <ThemedView style={[styles.container, { backgroundColor, justifyContent: 'center', alignItems: 'center' }]}>
        <IconSymbol name="exclamationmark.triangle" size={48} color={errorColor} />
        <ThemedText style={styles.errorText} selectable>
          {error}
        </ThemedText>
        <TouchableOpacity
          style={[styles.retryButton, { backgroundColor: actionButtonBackground }]}
          onPress={loadData}
        >
          <ThemedText style={[styles.retryButtonText, { color: actionButtonText }]}>
            Retry
          </ThemedText>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.secondaryButton, { borderColor: tintColor }]}
          onPress={signIn}
        >
          <ThemedText style={[styles.secondaryButtonText, { color: tintColor }]}>
            Sign in again
          </ThemedText>
        </TouchableOpacity>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={[styles.container, { backgroundColor }]}>
      <FolderSelectionModal
        visible={showFolderModal}
        onClose={() => setShowFolderModal(false)}
        onSelectFolder={isPickingLabels ? handleToggleLabel : handleMoveToFolder}
        currentFolderId={isPickingLabels ? undefined : (folderId || 'INBOX')}
        title={isPickingLabels ? 'Labels' : undefined}
        folderFilter={isPickingLabels ? canAddLabel : undefined}
        canCreateLabel={!isPickingLabels}
        labelStates={isPickingLabels ? labelStates : undefined}
      />
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <IconSymbol name="chevron.left" size={24} color={textColor} />
          </TouchableOpacity>
          <ThemedText style={styles.folderBadge} numberOfLines={1}>{folderName}</ThemedText>
        </View>
        <View style={styles.headerActions}>
          {actionLoading ? (
            <ActivityIndicator color={textColor} style={{ marginRight: 16 }} />
          ) : (
            <>
              {selectionAction === 'archive' && (
                <TouchableOpacity
                  onPress={handleArchiveOrRemove}
                  style={[styles.actionButton, styles.actionHitSlop]}
                  accessibilityLabel="Archive"
                  {...{ title: "Archive" } as any}
                >
                  <IconSymbol name="archivebox" size={isLargeScreen ? 28 : 22} color={textColor} />
                </TouchableOpacity>
              )}
              {selectionAction === 'remove-label' && (
                <TouchableOpacity
                  onPress={handleArchiveOrRemove}
                  style={[styles.actionButton, styles.actionHitSlop]}
                  accessibilityLabel="Remove label"
                  {...{ title: "Remove label" } as any}
                >
                  <IconSymbol name="tag.slash" size={isLargeScreen ? 28 : 22} color={textColor} />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={handleMarkAsUnread}
                style={[styles.actionButton, styles.actionHitSlop]}
                accessibilityLabel="Mark as unread"
                {...{ title: "Mark as unread" } as any}
              >
                <IconSymbol name="envelope.badge" size={isLargeScreen ? 28 : 22} color={textColor} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => openFolderModal(true)}
                style={[styles.actionButton, styles.actionHitSlop]}
                accessibilityLabel="Labels"
                {...{ title: "Labels" } as any}
              >
                <IconSymbol name="tag" size={isLargeScreen ? 28 : 22} color={textColor} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => openFolderModal(false)}
                style={[styles.actionButton, styles.actionHitSlop]}
                accessibilityLabel="Move to folder"
                {...{ title: "Move to folder" } as any}
              >
                <IconSymbol name="folder" size={isLargeScreen ? 28 : 22} color={textColor} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleOpenInGmail}
                style={[styles.actionButton, styles.actionHitSlop]}
                accessibilityLabel="Open in Gmail"
                {...{ title: "Open in Gmail" } as any}
              >
                <IconSymbol name="arrow.up.right.square" size={isLargeScreen ? 28 : 22} color={textColor} />
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      {email && (
        <ScrollView
          ref={scrollViewRef}
          style={styles.content}
          scrollEnabled={!isPinching}
          scrollEventThrottle={16}
          onScroll={(event) => {
            scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
          }}
          onContentSizeChange={() => {
            // The email was just resized by a pinch: keep the pinched spot in place.
            if (pendingScrollRef.current === null) return;
            scrollViewRef.current?.scrollTo({ y: pendingScrollRef.current, animated: false });
            pendingScrollRef.current = null;
          }}
        >
          <View style={styles.emailHeader}>
            <View style={styles.subjectRow}>
              <ThemedText type="title" style={styles.subject}>{email.subject}</ThemedText>
              <TouchableOpacity
                onPress={handleToggleStar}
                disabled={isTogglingStar || actionLoading}
                style={[styles.starButton, isTogglingStar && styles.starButtonBusy]}
                accessibilityRole="button"
                accessibilityLabel={isStarred(email) ? 'Unstar' : 'Star'}
                {...{ title: isStarred(email) ? 'Unstar' : 'Star' } as any}
              >
                <IconSymbol
                  name={isStarred(email) ? 'star.fill' : 'star'}
                  size={isLargeScreen ? 28 : 24}
                  color={isStarred(email) ? STAR_COLOR : textColor}
                />
              </TouchableOpacity>
            </View>
            
            {/* Labels */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.labelsContainer}>
              {email.labelIds
                .filter(isChipLabel)
                .map(id => {
                  const label = labelsMap[id];
                  if (!label) return null;
                  return (
                    <LabelChip
                      key={id}
                      name={label.name}
                      backgroundColor={label.backgroundColor}
                      textColor={label.textColor}
                    />
                  );
                })}
            </ScrollView>

            <View style={styles.senderRow}>
              <View style={[styles.avatar, { backgroundColor: tintColor + '20' }]}>
                <ThemedText style={[styles.avatarText, { color: tintColor }]}>
                  {getFromName(email.from).charAt(0).toUpperCase()}
                </ThemedText>
              </View>
              <View style={styles.senderInfo}>
                <View style={styles.nameRow}>
                  <ThemedText style={styles.fromName}>{getFromName(email.from)}</ThemedText>
                  <ThemedText style={styles.dateText}>{formattedDate}</ThemedText>
                </View>
                <ThemedText style={styles.fromEmail}>{email.from}</ThemedText>
                <ThemedText style={styles.toText}>to {email.to}</ThemedText>
                {email.cc && <ThemedText style={styles.toText}>cc {email.cc}</ThemedText>}
              </View>
            </View>
            <AttachmentList attachments={email.attachments} />
          </View>
          
          <View style={[styles.divider, { backgroundColor: separatorColor }]} />
          
          <View style={styles.bodyContainer}>
            {email.htmlBody ? (
              Platform.OS === 'web' ? (
                <iframe
                  srcDoc={htmlContent || ''}
                  style={{
                    width: '100%',
                    height: iframeHeight,
                    border: 'none',
                    backgroundColor: 'transparent',
                    overflow: 'hidden',
                  }}
                  title="Email Content"
                />
              ) : (
                <NativeWebView
                  originWhitelist={['*']}
                  source={{ html: htmlContent || '' }}
                  style={{ height: webViewHeight, backgroundColor: 'transparent' }}
                  // iOS only: lets an email wider than the screen pan sideways.
                  scrollEnabled={canPanEmail}
                  bounces={false}
                  // iOS only: by default the web view puts back the status bar style from when the
                  // email was opened, which is unreadable after a dark/light mode switch.
                  autoManageStatusBarEnabled={false}
                  setBuiltInZoomControls={false}
                  injectedJavaScript={getEmailWebViewInjectedJavaScript('native')}
                  onMessage={(event: any) => {
                    const data = event?.nativeEvent?.data;
                    if (!data) return;
                    let height: number | null = null;
                    try {
                      const payload = JSON.parse(data);
                      if (payload?.type === 'emailPinch') {
                        setIsPinching(payload.active === true);
                        return;
                      }
                      if (payload?.type === 'emailPan') {
                        setCanPanEmail(payload.canPan === true);
                        return;
                      }
                      pendingScrollRef.current = payload?.scrollBy
                        ? Math.max(0, scrollOffsetRef.current + payload.scrollBy)
                        : null;
                      if (payload && typeof payload.height === 'number') {
                        height = payload.height;
                      }
                    } catch {
                      const parsed = Number(data);
                      if (Number.isFinite(parsed)) {
                        height = parsed;
                      }
                    }
                    if (height && height > 0) {
                      measuredHeightRef.current = true;
                      setWebViewHeight(height);
                    }
                  }}
                  onShouldStartLoadWithRequest={(request: any) => {
                    if (request.url !== 'about:blank') {
                      Linking.openURL(request.url);
                      return false;
                    }
                    return true;
                  }}
                />
              )
            ) : (
              <ThemedText style={styles.bodyText}>
                {splitTextOnUrls(email.plainTextBody || email.snippet || '').map((seg, i) =>
                  seg.type === 'url' ? (
                    <ThemedText
                      key={i}
                      style={{ color: tintColor, textDecorationLine: 'underline' }}
                      onPress={() => Linking.openURL(seg.value)}
                      accessibilityRole="link"
                    >
                      {seg.value}
                    </ThemedText>
                  ) : (
                    <ThemedText key={i}>{seg.value}</ThemedText>
                  )
                )}
              </ThemedText>
            )}
          </View>
        </ScrollView>
      )}
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 50,
    paddingBottom: 8,
    paddingHorizontal: 8,
  },
  backButton: {
    padding: 8,
  },
  headerActions: {
    flexDirection: 'row',
  },
  actionButton: {
    padding: 12,
  },
  actionHitSlop: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
  },
  emailHeader: {
    padding: 16,
  },
  subjectRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  starButton: {
    minWidth: 44,
    minHeight: 44,
    marginTop: -8,
    marginRight: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starButtonBusy: {
    opacity: 0.4,
  },
  subject: {
    flex: 1,
    fontSize: 22,
    marginBottom: 12,
    lineHeight: 28,
  },
  labelsContainer: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
    fontWeight: 'bold',
  },
  senderInfo: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fromName: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  fromEmail: {
    fontSize: 13,
    opacity: 0.7,
  },
  dateText: {
    fontSize: 12,
    opacity: 0.6,
  },
  toText: {
    fontSize: 13,
    opacity: 0.7,
    marginTop: 2,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 16,
  },
  bodyContainer: {
    padding: 16,
  },
  bodyText: {
    fontSize: 16,
    lineHeight: 24,
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  errorText: {
    fontSize: 16,
    textAlign: 'center',
    marginVertical: 16,
    paddingHorizontal: 32,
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
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  secondaryButtonText: {
    fontWeight: '600',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  folderBadge: {
    fontSize: 16,
    fontWeight: '600',
    opacity: 0.7,
  },
});

export default EmailDetailScreen;
