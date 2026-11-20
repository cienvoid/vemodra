import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Image,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { Heart, Plus, ListMusic, X, Check, FolderPlus, ArrowDownToLine, Download, UserCheck, ChevronLeft, AlertCircle } from 'lucide-react-native';
import { Track, Playlist } from '../../types/music';
import { DatabaseService } from '../../services/storage/database';
import { PALETTE } from '../../theme/colors';
import { TactileButton } from '../common/TactileButton';
import { useLibraryStore } from '../../store/useLibraryStore';
import { useProfileStore } from '../../store/useProfileStore';

interface TrackMenuModalProps {
  track: Track | null;
  visible: boolean;
  onClose: () => void;
  asOverlay?: boolean;
}

export const TrackMenuModal: React.FC<TrackMenuModalProps> = ({
  track,
  visible,
  onClose,
  asOverlay = false,
}) => {
  const [isLiked, setIsLiked] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [isInProfile, setIsInProfile] = useState(false);
  const [showPlaylistPicker, setShowPlaylistPicker] = useState(false);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [showCreateInput, setShowCreateInput] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isActionPending, setIsActionPending] = useState(false);

  const { refreshLibrary } = useLibraryStore();
  const { refreshProfileSongs } = useProfileStore();

  useEffect(() => {
    if (track && visible) {
      DatabaseService.isSongLiked(track.id).then(setIsLiked);
      DatabaseService.isSongOffline(track.id).then(setIsOffline);
      DatabaseService.isSongInProfile(track.id, track.title, track.artist).then(setIsInProfile);
      DatabaseService.getPlaylists().then(setPlaylists);
      setShowPlaylistPicker(false);
      setShowCreateInput(false);
      setStatusMessage(null);
      setIsActionPending(false);
    }
  }, [track, visible]);

  if (!visible || !track) return null;

  const handleOpenPlaylistPicker = () => {
    if (isActionPending) return;
    setShowPlaylistPicker(true);
  };

  const handleToggleLike = async () => {
    if (isActionPending) return;
    setIsActionPending(true);

    const nextState = !isLiked;
    setIsLiked(nextState);
    setStatusMessage(nextState ? 'Ditambahkan ke Lagu Favorit ❤️' : 'Dihapus dari Lagu Favorit');

    try {
      if (nextState) {
        await DatabaseService.addLikedSong(track);
      } else {
        await DatabaseService.removeLikedSong(track.id);
      }
      await refreshLibrary();
    } catch (err) {
      console.warn('handleToggleLike error:', err);
      setIsLiked(!nextState);
    } finally {
      setTimeout(() => {
        setIsActionPending(false);
        onClose();
      }, 750);
    }
  };

  const handleToggleOffline = async () => {
    if (isActionPending) return;
    setIsActionPending(true);

    const nextState = !isOffline;

    try {
      if (nextState) {
        setStatusMessage('Mengunduh lagu ke penyimpanan... ⏳');
        setIsOffline(true);

        // 1. Resolve direct audio stream if needed
        let downloadSourceUrl = track.url;
        if ((track.id.startsWith('yt_') || track.id.startsWith('sp_')) && track.url.includes('/api/stream')) {
          try {
            const resolveEndpoint = track.url.replace('/api/stream', '/api/resolve');
            const resolveRes = await fetch(resolveEndpoint, { headers: { Accept: 'application/json' } });
            if (resolveRes.ok) {
              const resolveData = await resolveRes.json();
              if (resolveData.streamUrl) {
                downloadSourceUrl = resolveData.streamUrl;
              }
            }
          } catch (e) {
            console.warn('[TrackMenuModal] Direct resolve before download error:', e);
          }
        }

        // 2. Download file to device document directory
        const safeId = track.id.replace(/[^a-zA-Z0-9_-]/g, '_');
        const targetLocalUri = `${FileSystem.documentDirectory}vemodra_offline_${safeId}.mp3`;

        const downloadResult = await FileSystem.downloadAsync(downloadSourceUrl, targetLocalUri);
        const savedUri = downloadResult?.uri || targetLocalUri;

        // 3. Register in SQLite database with file:// local URI
        await DatabaseService.addOfflineSong(track, savedUri);
        setStatusMessage('Tersimpan offline di HP! 📥');
      } else {
        setIsOffline(false);
        setStatusMessage('Dihapus dari Lagu Offline');
        await DatabaseService.removeOfflineSong(track.id);
      }
      await refreshLibrary();
    } catch (err) {
      console.warn('handleToggleOffline error:', err);
      setIsOffline(!nextState);
      setStatusMessage('Gagal mengunduh lagu offline');
    } finally {
      setTimeout(() => {
        setIsActionPending(false);
        onClose();
      }, 850);
    }
  };

  const handleToggleProfileSong = async () => {
    if (isActionPending) return;

    if (isInProfile) {
      // User is removing from profile
      setIsActionPending(true);
      setIsInProfile(false);
      setStatusMessage('Dihapus dari Profil');

      try {
        await DatabaseService.removeProfileSong(track.id, track.title, track.artist);
        await refreshProfileSongs();
      } catch (err) {
        console.warn('handleToggleProfileSong remove error:', err);
      } finally {
        setTimeout(() => {
          setIsActionPending(false);
          onClose();
        }, 700);
      }
    } else {
      // User is trying to ADD to profile
      // Check maximum 10 songs limit
      const currentCount = await DatabaseService.getProfileSongsCount();
      if (currentCount >= 10) {
        Alert.alert(
          'Profil Penuh (Maksimal 10 Lagu)',
          'Profil sudah mencapai batas maksimal 10 lagu. Anda harus menghapus salah satu lagu dari profil terlebih dahulu sebelum menambahkan lagu baru.'
        );
        setStatusMessage('Profil penuh! Maksimal 10 lagu. Hapus lagu lain terlebih dahulu.');
        return;
      }

      setIsActionPending(true);
      const result = await DatabaseService.addProfileSong(track);

      if (!result.success) {
        Alert.alert(
          'Profil Penuh',
          result.message || 'Maksimal 10 lagu yang dapat ditampilkan di profil.'
        );
        setStatusMessage(result.message || 'Profil penuh! Maksimal 10 lagu.');
        setIsActionPending(false);
        return;
      }

      setIsInProfile(true);
      setStatusMessage('Ditampilkan di Profil! ⭐');
      await refreshProfileSongs();

      setTimeout(() => {
        setIsActionPending(false);
        onClose();
      }, 750);
    }
  };

  const handleAddToPlaylist = async (playlistId: string, playlistName: string) => {
    if (isActionPending) return;
    setIsActionPending(true);

    try {
      await DatabaseService.addTrackToPlaylist(playlistId, track);
      setStatusMessage(`Ditambahkan ke "${playlistName}" 🎵`);
      await refreshLibrary();
      setTimeout(() => {
        setIsActionPending(false);
        onClose();
      }, 900);
    } catch {
      setStatusMessage('Lagu sudah ada di playlist ini');
      setIsActionPending(false);
    }
  };

  const handleCreateNewPlaylist = async () => {
    if (!newPlaylistName.trim() || isActionPending) return;
    setIsActionPending(true);

    try {
      const pl = await DatabaseService.createPlaylist(newPlaylistName.trim());
      await DatabaseService.addTrackToPlaylist(pl.id, track);
      setStatusMessage(`Playlist "${newPlaylistName}" dibuat & lagu ditambahkan!`);
      await refreshLibrary();
      setTimeout(() => {
        setIsActionPending(false);
        onClose();
      }, 1000);
    } catch (e) {
      Alert.alert('Gagal', 'Tidak dapat membuat playlist baru');
      setIsActionPending(false);
    }
  };

  const modalBody = (
    <View style={styles.sheetOverlayWrap}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={styles.sheetContainer}>
          {/* Header Track Info */}
          <View style={styles.trackHeader}>
            <Image
              source={{
                uri:
                  track.artwork ||
                  'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=500&q=80',
              }}
              style={styles.trackImage}
            />
            <View style={styles.trackText}>
              <Text numberOfLines={1} style={styles.trackTitle}>
                {track.title}
              </Text>
              <Text numberOfLines={1} style={styles.trackArtist}>
                {track.artist} {track.album ? `• ${track.album}` : ''}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={PALETTE.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Feedback Toast */}
          {statusMessage && (
            <View
              style={[
                styles.statusToast,
                (statusMessage.includes('penuh') || statusMessage.includes('Gagal')) && {
                  backgroundColor: 'rgba(239, 68, 68, 0.22)',
                  borderColor: 'rgba(239, 68, 68, 0.5)',
                },
              ]}
            >
              {statusMessage.includes('penuh') || statusMessage.includes('Gagal') ? (
                <AlertCircle size={16} color="#F87171" />
              ) : (
                <Check size={16} color={PALETTE.softHighlight} />
              )}
              <Text
                style={[
                  styles.statusText,
                  (statusMessage.includes('penuh') || statusMessage.includes('Gagal')) && {
                    color: '#FCA5A5',
                  },
                ]}
              >
                {statusMessage}
              </Text>
            </View>
          )}

          {!showPlaylistPicker ? (
            <View style={styles.menuOptions}>
              {/* Option 1: Save to Playlist */}
              <TouchableOpacity
                style={styles.menuItem}
                onPress={handleOpenPlaylistPicker}
              >
                <View style={styles.iconBox}>
                  <ListMusic size={22} color={PALETTE.softHighlight} />
                </View>
                <View style={styles.menuItemTextCol}>
                  <Text style={styles.menuItemTitle}>Tambahkan ke Playlist</Text>
                  <Text style={styles.menuItemSubtitle}>
                    Simpan lagu ini ke salah satu playlist buatanmu
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Option 2: Favorite / Sukai */}
              <TouchableOpacity
                style={styles.menuItem}
                onPress={handleToggleLike}
              >
                <View
                  style={[
                    styles.iconBox,
                    isLiked && { backgroundColor: 'rgba(239, 68, 68, 0.2)' },
                  ]}
                >
                  <Heart
                    size={22}
                    color={isLiked ? '#EF4444' : PALETTE.softHighlight}
                    fill={isLiked ? '#EF4444' : 'transparent'}
                  />
                </View>
                <View style={styles.menuItemTextCol}>
                  <Text style={styles.menuItemTitle}>
                    {isLiked ? 'Hapus dari Lagu Favorit' : 'Sukai Lagu'}
                  </Text>
                  <Text style={styles.menuItemSubtitle}>
                    {isLiked
                      ? 'Lagu ini ada di koleksi favoritmu'
                      : 'Simpan ke daftar lagu yang kamu sukai'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Option 3: Simpan Offline */}
              <TouchableOpacity
                style={styles.menuItem}
                onPress={handleToggleOffline}
              >
                <View
                  style={[
                    styles.iconBox,
                    isOffline && { backgroundColor: 'rgba(56, 189, 248, 0.2)' },
                  ]}
                >
                  <ArrowDownToLine
                    size={22}
                    color={isOffline ? '#38BDF8' : PALETTE.softHighlight}
                  />
                </View>
                <View style={styles.menuItemTextCol}>
                  <Text style={styles.menuItemTitle}>
                    {isOffline ? 'Tersimpan Offline' : 'Simpan Offline'}
                  </Text>
                  <Text style={styles.menuItemSubtitle}>
                    {isOffline
                      ? 'Lagu sudah tersimpan di penyimpanan perangkat'
                      : 'Dengarkan lagu kapan saja tanpa kuota internet'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Option 4: Tampilkan di Profil */}
              <TouchableOpacity
                style={styles.menuItem}
                onPress={handleToggleProfileSong}
              >
                <View
                  style={[
                    styles.iconBox,
                    isInProfile && { backgroundColor: 'rgba(168, 85, 247, 0.2)' },
                  ]}
                >
                  <UserCheck
                    size={22}
                    color={isInProfile ? '#A855F7' : PALETTE.softHighlight}
                  />
                </View>
                <View style={styles.menuItemTextCol}>
                  <Text style={styles.menuItemTitle}>
                    {isInProfile ? 'Hapus dari Profil' : 'Tampilkan di Profil'}
                  </Text>
                  <Text style={styles.menuItemSubtitle}>
                    {isInProfile
                      ? 'Lagu ini sedang dipajang di halaman profilmu'
                      : 'Unggah & tampilkan lagu ini di halaman profil Anda'}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          ) : (
            /* Playlist Picker View */
            <View style={styles.playlistSection}>
              <View style={styles.playlistSectionHeader}>
                <TouchableOpacity
                  onPress={() => {
                    setShowPlaylistPicker(false);
                    setShowCreateInput(false);
                  }}
                  style={styles.pickerBackBtn}
                  activeOpacity={0.7}
                >
                  <ChevronLeft size={20} color={PALETTE.textPrimary} />
                  <Text style={styles.playlistSectionTitle}>Pilih Playlist</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setShowCreateInput(!showCreateInput)}
                  style={styles.newPlaylistBtn}
                >
                  <FolderPlus size={16} color={PALETTE.softHighlight} />
                  <Text style={styles.newPlaylistBtnText}>Buat Baru</Text>
                </TouchableOpacity>
              </View>

              {showCreateInput && (
                <View style={styles.createRow}>
                  <TextInput
                    value={newPlaylistName}
                    onChangeText={setNewPlaylistName}
                    placeholder="Nama playlist baru..."
                    placeholderTextColor={PALETTE.textMuted}
                    style={styles.createInput}
                    autoFocus
                  />
                  <TouchableOpacity
                    onPress={handleCreateNewPlaylist}
                    style={styles.createSaveBtn}
                  >
                    <Text style={styles.createSaveBtnText}>Simpan</Text>
                  </TouchableOpacity>
                </View>
              )}

              <ScrollView style={styles.playlistScroll}>
                {playlists.length === 0 && !showCreateInput ? (
                  <View style={styles.emptyPlaylist}>
                    <Text style={styles.emptyText}>Belum ada playlist.</Text>
                    <TouchableOpacity
                      onPress={() => setShowCreateInput(true)}
                      style={styles.createFirstBtn}
                    >
                      <Text style={styles.createFirstText}>+ Buat Playlist Pertama</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  playlists.map((pl) => (
                    <TouchableOpacity
                      key={pl.id}
                      style={styles.playlistItem}
                      onPress={() => handleAddToPlaylist(pl.id, pl.name)}
                    >
                      <View style={styles.playlistIcon}>
                        <ListMusic size={18} color={PALETTE.softHighlight} />
                      </View>
                      <View style={styles.playlistTextWrapper}>
                        <Text style={styles.playlistName}>{pl.name}</Text>
                        <Text style={styles.playlistCount}>
                          {pl.trackCount || 0} lagu
                        </Text>
                      </View>
                      <Plus size={18} color={PALETTE.textMuted} />
                    </TouchableOpacity>
                  ))
                )}
              </ScrollView>
            </View>
          )}
        </View>
      </View>
    );

    if (asOverlay) {
      return (
        <View style={styles.overlayRoot}>
          {modalBody}
        </View>
      );
    }

    return (
      <Modal
        visible={visible}
        transparent={true}
        animationType="fade"
        statusBarTranslucent={true}
        onRequestClose={onClose}
      >
        <View style={styles.modalRoot}>
          {modalBody}
        </View>
      </Modal>
    );
  };

  const styles = StyleSheet.create({
    modalRoot: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    overlayRoot: {
      ...StyleSheet.absoluteFill,
      zIndex: 99999,
      elevation: 25,
      justifyContent: 'flex-end',
    },
    sheetOverlayWrap: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: {
      ...StyleSheet.absoluteFill,
      backgroundColor: 'rgba(0, 0, 0, 0.72)',
    },
    sheetContainer: {
      backgroundColor: '#161224',
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 20,
      paddingHorizontal: 20,
      paddingBottom: 36,
      borderWidth: 1,
      borderColor: 'rgba(255, 255, 255, 0.12)',
      maxHeight: '75%',
      zIndex: 2,
      elevation: 26,
    },
  trackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  trackImage: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: '#231c38',
  },
  trackText: {
    flex: 1,
    marginLeft: 14,
  },
  trackTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  trackArtist: {
    fontSize: 13,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  statusToast: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginTop: 12,
    gap: 8,
  },
  statusText: {
    color: PALETTE.softHighlight,
    fontSize: 13,
    fontWeight: '600',
  },
  menuOptions: {
    paddingVertical: 14,
    gap: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(124, 58, 237, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  menuItemTextCol: {
    flex: 1,
  },
  menuItemTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  menuItemSubtitle: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
  playlistSection: {
    paddingVertical: 14,
    maxHeight: 280,
  },
  playlistSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  pickerBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  playlistSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  newPlaylistBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    borderRadius: 8,
  },
  newPlaylistBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: PALETTE.softHighlight,
  },
  createRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  createInput: {
    flex: 1,
    height: 42,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 10,
    paddingHorizontal: 12,
    color: PALETTE.textPrimary,
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  createSaveBtn: {
    backgroundColor: PALETTE.primary,
    borderRadius: 10,
    paddingHorizontal: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  createSaveBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  playlistScroll: {
    maxHeight: 200,
  },
  emptyPlaylist: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  emptyText: {
    color: PALETTE.textMuted,
    fontSize: 13,
  },
  createFirstBtn: {
    marginTop: 10,
    paddingVertical: 6,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(124, 58, 237, 0.3)',
    borderRadius: 8,
  },
  createFirstText: {
    color: PALETTE.softHighlight,
    fontSize: 13,
    fontWeight: '600',
  },
  playlistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  playlistIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: 'rgba(124, 58, 237, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  playlistTextWrapper: {
    flex: 1,
  },
  playlistName: {
    fontSize: 14,
    fontWeight: '600',
    color: PALETTE.textPrimary,
  },
  playlistCount: {
    fontSize: 11,
    color: PALETTE.textMuted,
  },
});
