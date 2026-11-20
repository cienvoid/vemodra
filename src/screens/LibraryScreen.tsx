import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Modal,
  TextInput,
  Alert,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  Dimensions,
} from 'react-native';
import {
  Plus,
  ListMusic,
  Heart,
  ListPlus,
  Radio,
  Play,
  Trash2,
  Check,
  X,
  ChevronLeft,
  Music,
  ExternalLink,
  ArrowDownToLine,
  Camera,
  ImagePlus,
  Pencil,
} from 'lucide-react-native';
import * as ImagePicker from 'expo-image-picker';
import { SpotifyLogo } from '../components/common/SpotifyLogo';
import { GradientBackground } from '../components/common/GradientBackground';
import { GlassCard } from '../components/common/GlassCard';
import { TrackListItem } from '../components/player/TrackListItem';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { PlayerManager } from '../services/audio/playerManager';
import { DatabaseService } from '../services/storage/database';
import { MusicSearchService } from '../services/metadata/musicSearchService';
import { Playlist, Track } from '../types/music';
import { PALETTE } from '../theme/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GRID_ITEM_SIZE = (SCREEN_WIDTH - 32 - 12) / 2;

interface LibraryScreenProps {
  route?: {
    params?: {
      initialTab?: 'playlists' | 'liked' | 'local';
    };
  };
}

export const LibraryScreen: React.FC<LibraryScreenProps> = ({ route }) => {
  // Modals state
  const [isActionSheetOpen, setIsActionSheetOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSpotifyModalOpen, setIsSpotifyModalOpen] = useState(false);

  // Form states
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [newPlaylistCoverUri, setNewPlaylistCoverUri] = useState<string | null>(null);
  const [spotifyUrl, setSpotifyUrl] = useState('');
  const [isImportingSpotify, setIsImportingSpotify] = useState(false);
  const [importStatusText, setImportStatusText] = useState('');

  // Navigation inside library: viewing liked songs, offline songs, or a selected playlist
  const [viewingLiked, setViewingLiked] = useState(false);
  const [viewingOffline, setViewingOffline] = useState(false);
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [isLoadingPlaylistTracks, setIsLoadingPlaylistTracks] = useState(false);
  const [isEditingPlaylistTitle, setIsEditingPlaylistTitle] = useState(false);
  const [editingPlaylistTitleValue, setEditingPlaylistTitleValue] = useState('');

  const {
    playlists,
    likedSongs,
    offlineSongs,
    createPlaylist,
    deletePlaylist,
    updatePlaylist,
    updatePlaylistCover,
    refreshLibrary,
  } = useLibraryStore();

  const { currentTrack, isPlaying, playTrack, toggleLikeCurrentTrack } = usePlayerStore();

  useEffect(() => {
    if (route?.params?.initialTab === 'liked') {
      setViewingLiked(true);
      setViewingOffline(false);
      setSelectedPlaylist(null);
    }
  }, [route?.params?.initialTab]);

  useEffect(() => {
    if (viewingLiked && likedSongs.length > 0) {
      PlayerManager.prewarmTracks(likedSongs);
    }
  }, [viewingLiked, likedSongs.length]);

  const pickImageFromDevice = async (): Promise<string | null> => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Izin Galeri', 'Aplikasi membutuhkan izin akses galeri untuk memilih foto sampul playlist.');
        return null;
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (!res.canceled && res.assets && res.assets.length > 0) {
        return res.assets[0].uri;
      }
      return null;
    } catch (err: any) {
      console.warn('Error picking image:', err);
      Alert.alert('Gagal', 'Tidak dapat mengambil foto dari galeri perangkat.');
      return null;
    }
  };

  const handlePickCoverForNewPlaylist = async () => {
    const uri = await pickImageFromDevice();
    if (uri) {
      setNewPlaylistCoverUri(uri);
    }
  };

  const handleChangePlaylistCover = async () => {
    if (!selectedPlaylist) return;
    const uri = await pickImageFromDevice();
    if (uri) {
      await updatePlaylistCover(selectedPlaylist.id, uri);
      setSelectedPlaylist((prev) => (prev ? { ...prev, coverUri: uri } : null));
    }
  };

  const handleOpenPlaylist = async (pl: Playlist) => {
    setIsEditingPlaylistTitle(false);
    setSelectedPlaylist(pl);
    setViewingLiked(false);
    setViewingOffline(false);
    setIsLoadingPlaylistTracks(true);
    try {
      const tracks = await DatabaseService.getPlaylistTracks(pl.id);
      setPlaylistTracks(tracks);

      // Prewarm tracks in background so they play instantly with zero delay
      if (tracks.length > 0) {
        PlayerManager.prewarmTracks(tracks);
      }

      // Auto-heal tracks that were previously saved with the playlist's profile picture
      if (pl.coverUri && tracks.some((t) => t.artwork === pl.coverUri)) {
        setTimeout(async () => {
          let hasUpdates = false;
          const updatedTracks = [...tracks];
          for (let i = 0; i < updatedTracks.length; i++) {
            const t = updatedTracks[i];
            if (t.artwork === pl.coverUri) {
              try {
                const res = await MusicSearchService.resolveArtwork(t.title, t.artist);
                if (res?.artwork && !res.artwork.includes('unsplash.com')) {
                  t.artwork = res.artwork;
                  if (res.album) t.album = res.album;
                  await DatabaseService.updatePlaylistTrackArtwork(pl.id, t.id, res.artwork, res.album);
                  hasUpdates = true;
                }
              } catch {}
            }
          }
          if (hasUpdates) {
            setPlaylistTracks([...updatedTracks]);
          }
        }, 150);
      }
    } catch {
      setPlaylistTracks([]);
    } finally {
      setIsLoadingPlaylistTracks(false);
    }
  };

  const handleStartEditPlaylistTitle = () => {
    if (!selectedPlaylist) return;
    setEditingPlaylistTitleValue(selectedPlaylist.name);
    setIsEditingPlaylistTitle(true);
  };

  const handleSavePlaylistTitle = async () => {
    if (!selectedPlaylist) return;
    const trimmed = editingPlaylistTitleValue.trim();
    if (!trimmed) {
      Alert.alert('Perhatian', 'Nama playlist tidak boleh kosong.');
      return;
    }
    try {
      await updatePlaylist(selectedPlaylist.id, trimmed, selectedPlaylist.description || '');
      setSelectedPlaylist((prev) => (prev ? { ...prev, name: trimmed } : null));
      setIsEditingPlaylistTitle(false);
    } catch (e) {
      Alert.alert('Error', 'Gagal memperbarui nama playlist.');
    }
  };

  const handleCancelEditPlaylistTitle = () => {
    setIsEditingPlaylistTitle(false);
    setEditingPlaylistTitleValue('');
  };

  const handlePlayAllPlaylist = () => {
    if (playlistTracks.length > 0) {
      playTrack(playlistTracks[0], playlistTracks, 'playlist');
    }
  };

  const handlePlayAllLiked = () => {
    if (likedSongs.length > 0) {
      playTrack(likedSongs[0], likedSongs, 'liked');
    }
  };

  const handlePlayAllOffline = () => {
    if (offlineSongs.length > 0) {
      playTrack(offlineSongs[0], offlineSongs, 'offline');
    }
  };

  const handleCreatePlaylist = async () => {
    if (!newPlaylistName.trim()) {
      Alert.alert('Perhatian', 'Nama playlist tidak boleh kosong.');
      return;
    }
    await createPlaylist(newPlaylistName.trim(), newPlaylistDesc.trim(), newPlaylistCoverUri || undefined);
    setNewPlaylistName('');
    setNewPlaylistDesc('');
    setNewPlaylistCoverUri(null);
    setIsCreateModalOpen(false);
    // User stays right in "Koleksi Saya" so they can comfortably see their new playlist in the collection grid
  };

  const handleImportSpotify = async () => {
    const rawUrl = spotifyUrl.trim();
    if (!rawUrl) {
      Alert.alert('Perhatian', 'Silakan tempel tautan playlist Spotify terlebih dahulu.');
      return;
    }

    setIsImportingSpotify(true);
    setImportStatusText('Menghubungi Spotify...');

    try {
      const result = await MusicSearchService.importSpotifyPlaylist(rawUrl);

      if (!result || !result.tracks || result.tracks.length === 0) {
        Alert.alert(
          'Gagal Mengimpor',
          'Playlist Spotify tidak ditemukan atau tidak memiliki lagu publik. Pastikan playlist berstatus Publik di Spotify.'
        );
        setIsImportingSpotify(false);
        setImportStatusText('');
        return;
      }

      setImportStatusText(`Menyimpan "${result.name}" (${result.tracks.length} lagu)...`);

      // Create playlist in SQLite with Spotify cover art
      const created = await DatabaseService.createPlaylist(
        result.name,
        result.description || `Diimpor dari Spotify (${result.tracks.length} lagu)`,
        result.coverArt || null
      );

      // Insert all tracks into the database
      for (const track of result.tracks) {
        await DatabaseService.addTrackToPlaylist(created.id, track);
      }

      await refreshLibrary();

      setIsSpotifyModalOpen(false);
      setSpotifyUrl('');
      setIsImportingSpotify(false);
      setImportStatusText('');

      Alert.alert(
        'Impor Berhasil! 🎵',
        `Playlist "${result.name}" berisi ${result.tracks.length} lagu berhasil disimpan ke koleksi Anda.`
      );
      // User stays in "Koleksi Saya"
    } catch (err: any) {
      setIsImportingSpotify(false);
      setImportStatusText('');
      Alert.alert('Terjadi Kesalahan', err?.message || 'Gagal mengimpor playlist Spotify.');
    }
  };

  const handleDeletePlaylist = (id: string, name: string) => {
    Alert.alert(
      'Hapus Playlist',
      `Apakah Anda yakin ingin menghapus playlist "${name}"?`,
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus',
          style: 'destructive',
          onPress: async () => {
            if (selectedPlaylist?.id === id) {
              setSelectedPlaylist(null);
            }
            await deletePlaylist(id);
          },
        },
      ]
    );
  };

  const handleClearAllLiked = () => {
    Alert.alert(
      'Kosongkan Favorit',
      'Apakah Anda yakin ingin menghapus semua lagu dari daftar favorit?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Semua',
          style: 'destructive',
          onPress: async () => {
            await DatabaseService.clearLikedSongs();
            await refreshLibrary();
            setViewingLiked(false);
          },
        },
      ]
    );
  };

  const handleRemoveLikedSong = async (trackId: string) => {
    await DatabaseService.removeLikedSong(trackId);
    await refreshLibrary();
  };

  const handleClearAllOffline = () => {
    Alert.alert(
      'Hapus Semua Lagu Offline',
      'Apakah Anda yakin ingin menghapus semua lagu yang tersimpan offline?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Semua',
          style: 'destructive',
          onPress: async () => {
            await DatabaseService.clearOfflineSongs();
            await refreshLibrary();
            setViewingOffline(false);
          },
        },
      ]
    );
  };

  const handleRemoveOfflineTrack = async (trackId: string) => {
    await DatabaseService.removeOfflineSong(trackId);
    await refreshLibrary();
  };

  const handleRemoveTrackFromPlaylist = async (trackId: string) => {
    if (!selectedPlaylist) return;
    try {
      await DatabaseService.removeTrackFromPlaylist(selectedPlaylist.id, trackId);
      const updated = await DatabaseService.getPlaylistTracks(selectedPlaylist.id);
      setPlaylistTracks(updated);
      await refreshLibrary();
    } catch (err) {
      console.warn('Error removing track from playlist:', err);
    }
  };

  // Has user created, liked, or saved offline songs yet?
  const isLibraryEmpty =
    playlists.length === 0 && likedSongs.length === 0 && (offlineSongs?.length || 0) === 0;

  // Timpa Full: whether user is inside a playlist, liked, or offline detail view
  const isInsideDetail = Boolean(selectedPlaylist || viewingLiked || viewingOffline);

  return (
    <GradientBackground>
      <View style={styles.container}>
        {/* Top Header: Title "Koleksi Saya", Subtitle "...lokal", and Plus Button (+) in Top Right */}
        {/* TIMPA FULL: Only visible when NOT inside any detail view */}
        {!isInsideDetail && (
          <View style={styles.headerRow}>
            <View style={styles.headerTextGroup}>
              <Text style={styles.screenTitle}>Koleksi Saya</Text>
              <Text style={styles.screenSubtitle}>
                Playlist, musik favorit, dan file audio lokal
              </Text>
            </View>

            {/* Plus button in top-right */}
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setIsActionSheetOpen(true)}
              style={styles.headerPlusBtn}
            >
              <Plus size={22} color="#FFFFFF" strokeWidth={2.5} />
            </TouchableOpacity>
          </View>
        )}

        {/* View Mode 1: Selected Playlist Detail */}
        {selectedPlaylist ? (
          <View style={{ flex: 1 }}>
            <View style={styles.playlistDetailHeader}>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  setSelectedPlaylist(null);
                  setIsEditingPlaylistTitle(false);
                }}
                style={styles.backBtn}
              >
                <ChevronLeft size={22} color={PALETTE.softHighlight} />
                <Text style={styles.backBtnText}>Kembali ke Koleksi</Text>
              </TouchableOpacity>

              <View style={styles.playlistHeroCard}>
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handleChangePlaylistCover}
                  style={styles.playlistHeroImageTouch}
                >
                  {selectedPlaylist.coverUri ? (
                    <Image
                      source={{ uri: selectedPlaylist.coverUri }}
                      style={styles.playlistHeroImage}
                    />
                  ) : (
                    <View style={styles.playlistHeroFallback}>
                      <ListMusic size={36} color={PALETTE.softHighlight} />
                    </View>
                  )}
                  <View style={styles.changeCoverBadge}>
                    <Camera size={12} color="#FFFFFF" />
                    <Text style={styles.changeCoverText}>Ganti</Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.playlistHeroInfo}>
                  {isEditingPlaylistTitle ? (
                    <View style={styles.editTitleRow}>
                      <TextInput
                        style={styles.editTitleInput}
                        value={editingPlaylistTitleValue}
                        onChangeText={setEditingPlaylistTitleValue}
                        autoFocus={true}
                        selectTextOnFocus={true}
                        placeholder="Nama playlist..."
                        placeholderTextColor={PALETTE.textMuted}
                        returnKeyType="done"
                        onSubmitEditing={handleSavePlaylistTitle}
                      />
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={handleSavePlaylistTitle}
                        style={styles.confirmTitleBtn}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <Check size={16} color="#FFFFFF" />
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={handleCancelEditPlaylistTitle}
                        style={styles.cancelTitleBtn}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                      >
                        <X size={16} color={PALETTE.textMuted} />
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.playlistTitleContainer}>
                      <Text style={styles.playlistHeroTitle} numberOfLines={2}>
                        {selectedPlaylist.name}
                      </Text>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={handleStartEditPlaylistTitle}
                        style={styles.editTitleBtn}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Pencil size={14} color={PALETTE.softHighlight} />
                      </TouchableOpacity>
                    </View>
                  )}
                  <Text style={styles.playlistHeroDesc} numberOfLines={2}>
                    {selectedPlaylist.description || 'Playlist Lokal Vemodra'}
                  </Text>
                  <Text style={styles.playlistHeroCount}>
                    {playlistTracks.length} Lagu tersimpan
                  </Text>

                  <View style={styles.heroActionRow}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => handleDeletePlaylist(selectedPlaylist.id, selectedPlaylist.name)}
                      style={styles.heroDeleteBtn}
                    >
                      <Trash2 size={14} color="#F87171" />
                      <Text style={styles.heroDeleteBtnText}>Hapus Playlist</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>

            {isLoadingPlaylistTracks ? (
              <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={PALETTE.primary} />
              </View>
            ) : (
              <FlatList
                data={playlistTracks}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                renderItem={({ item }) => {
                  const isActive = currentTrack?.id === item.id;
                  return (
                    <View style={styles.trackItemWithDelete}>
                      <View style={{ flex: 1 }}>
                        <TrackListItem
                          track={item}
                          isActive={isActive}
                          isPlaying={isActive && isPlaying}
                          onPress={() => playTrack(item, playlistTracks, 'playlist')}
                        />
                      </View>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleRemoveTrackFromPlaylist(item.id)}
                        style={styles.removeTrackBtn}
                      >
                        <Trash2 size={16} color="rgba(248, 113, 113, 0.7)" />
                      </TouchableOpacity>
                    </View>
                  );
                }}
              />
            )}
          </View>
        ) : viewingLiked ? (
          /* View Mode 2: Liked Songs Detail */
          <View style={{ flex: 1 }}>
            <View style={styles.playlistDetailHeader}>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setViewingLiked(false)}
                style={styles.backBtn}
              >
                <ChevronLeft size={22} color={PALETTE.softHighlight} />
                <Text style={styles.backBtnText}>Kembali ke Koleksi</Text>
              </TouchableOpacity>

              <View style={styles.playlistHeroCard}>
                <View style={[styles.playlistHeroFallback, { backgroundColor: 'rgba(239, 68, 68, 0.25)' }]}>
                  <Heart size={36} color="#F87171" fill="#F87171" />
                </View>
                <View style={styles.playlistHeroInfo}>
                  <Text style={styles.playlistHeroTitle}>Lagu Favorit</Text>
                  <Text style={styles.playlistHeroDesc}>
                    Semua lagu yang Anda sukai
                  </Text>
                  <Text style={styles.playlistHeroCount}>
                    {likedSongs.length} Lagu tersimpan
                  </Text>

                  <View style={styles.heroActionRow}>
                    {likedSongs.length > 0 && (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={handlePlayAllLiked}
                        style={styles.playAllBtn}
                      >
                        <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                        <Text style={styles.playAllBtnText}>Putar Semua</Text>
                      </TouchableOpacity>
                    )}
                    {likedSongs.length > 0 && (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={handleClearAllLiked}
                        style={styles.heroDeleteBtn}
                      >
                        <Trash2 size={14} color="#F87171" />
                        <Text style={styles.heroDeleteBtnText}>Kosongkan</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            </View>

            <FlatList
              data={likedSongs}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isActive = currentTrack?.id === item.id;
                return (
                  <View style={styles.trackItemWithDelete}>
                    <View style={{ flex: 1 }}>
                      <TrackListItem
                        track={item}
                        isActive={isActive}
                        isPlaying={isActive && isPlaying}
                        isLiked={true}
                        onPress={() => playTrack(item, likedSongs, 'liked')}
                        onLikePress={() => toggleLikeCurrentTrack()}
                      />
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => handleRemoveLikedSong(item.id)}
                      style={styles.removeTrackBtn}
                    >
                      <Trash2 size={16} color="rgba(248, 113, 113, 0.7)" />
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          </View>
        ) : viewingOffline ? (
          /* View Mode 3: Offline Songs Detail */
          <View style={{ flex: 1 }}>
            <View style={styles.playlistDetailHeader}>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setViewingOffline(false)}
                style={styles.backBtn}
              >
                <ChevronLeft size={22} color={PALETTE.softHighlight} />
                <Text style={styles.backBtnText}>Kembali ke Koleksi</Text>
              </TouchableOpacity>

              <View style={styles.playlistHeroCard}>
                <View style={[styles.playlistHeroFallback, { backgroundColor: 'rgba(56, 189, 248, 0.25)' }]}>
                  <ArrowDownToLine size={36} color="#38BDF8" />
                </View>
                <View style={styles.playlistHeroInfo}>
                  <Text style={styles.playlistHeroTitle}>Lagu Offline</Text>
                  <Text style={styles.playlistHeroDesc}>
                    Semua lagu yang disimpan untuk didengarkan offline
                  </Text>
                  <Text style={styles.playlistHeroCount}>
                    {offlineSongs.length} Lagu tersimpan
                  </Text>

                  <View style={styles.heroActionRow}>
                    {offlineSongs.length > 0 && (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={handlePlayAllOffline}
                        style={styles.playAllBtn}
                      >
                        <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                        <Text style={styles.playAllBtnText}>Putar Semua</Text>
                      </TouchableOpacity>
                    )}
                    {offlineSongs.length > 0 && (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={handleClearAllOffline}
                        style={styles.heroDeleteBtn}
                      >
                        <Trash2 size={14} color="#F87171" />
                        <Text style={styles.heroDeleteBtnText}>Hapus Semua</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            </View>

            <FlatList
              data={offlineSongs}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => {
                const isActive = currentTrack?.id === item.id;
                return (
                  <View style={styles.trackItemWithDelete}>
                    <View style={{ flex: 1 }}>
                      <TrackListItem
                        track={item}
                        isActive={isActive}
                        isPlaying={isActive && isPlaying}
                        onPress={() => playTrack(item, offlineSongs, 'offline')}
                      />
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => handleRemoveOfflineTrack(item.id)}
                      style={styles.removeTrackBtn}
                    >
                      <Trash2 size={16} color="rgba(248, 113, 113, 0.7)" />
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          </View>
        ) : isLibraryEmpty ? (
          /* When user hasn't made anything yet: subtle "masih kosong" text in center */
          <View style={styles.emptyCenterWrap}>
            <Text style={styles.emptyCenterText}>masih kosong</Text>
          </View>
        ) : (
          /* When user has created/imported items: Square Buttons Grid ("kotak persegi") */
          <FlatList
            data={[
              ...(likedSongs.length > 0
                ? [{ id: '__liked__', isLikedCard: true, name: 'Lagu Favorit', trackCount: likedSongs.length }]
                : []),
              ...(offlineSongs.length > 0
                ? [{ id: '__offline__', isOfflineCard: true, name: 'Lagu Offline', trackCount: offlineSongs.length }]
                : []),
              ...playlists,
            ]}
            keyExtractor={(item: any) => item.id}
            numColumns={2}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            renderItem={({ item }: { item: any }) => {
              if (item.isLikedCard) {
                return (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      setViewingLiked(true);
                      setViewingOffline(false);
                      setSelectedPlaylist(null);
                    }}
                    style={styles.squareCardWrap}
                  >
                    <View style={styles.squareCardInner}>
                      <View style={[styles.squareCoverFallback, { backgroundColor: 'rgba(239, 68, 68, 0.2)' }]}>
                        <Heart size={38} color="#F87171" fill="#F87171" />
                      </View>
                      <View style={styles.squareOverlay}>
                        <Text style={styles.squareTitle} numberOfLines={1}>
                          Lagu Favorit
                        </Text>
                        <Text style={styles.squareSub} numberOfLines={1}>
                          {item.trackCount} lagu
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }

              if (item.isOfflineCard) {
                return (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={() => {
                      setViewingLiked(false);
                      setSelectedPlaylist(null);
                      setViewingOffline(true);
                    }}
                    style={styles.squareCardWrap}
                  >
                    <View style={styles.squareCardInner}>
                      <View style={[styles.squareCoverFallback, { backgroundColor: 'rgba(56, 189, 248, 0.2)' }]}>
                        <ArrowDownToLine size={38} color="#38BDF8" />
                      </View>
                      <View style={styles.squareOverlay}>
                        <Text style={styles.squareTitle} numberOfLines={1}>
                          Lagu Offline
                        </Text>
                        <Text style={styles.squareSub} numberOfLines={1}>
                          {item.trackCount} lagu
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              }

              return (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => handleOpenPlaylist(item)}
                  style={styles.squareCardWrap}
                >
                  <View style={styles.squareCardInner}>
                    {item.coverUri ? (
                      <Image source={{ uri: item.coverUri }} style={styles.squareCoverImage} />
                    ) : (
                      <View style={styles.squareCoverFallback}>
                        <ListMusic size={38} color={PALETTE.softHighlight} />
                      </View>
                    )}
                    <View style={styles.squareOverlay}>
                      <Text style={styles.squareTitle} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Text style={styles.squareSub} numberOfLines={1}>
                        {item.trackCount || 0} lagu
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            }}
          />
        )}

        {/* Action Sheet Modal for "+" Button (Pure 2 Options: Buat Playlist & Impor Spotify) */}
        <Modal
          visible={isActionSheetOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIsActionSheetOpen(false)}
        >
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => setIsActionSheetOpen(false)}
            style={styles.modalBackdrop}
          >
            <TouchableOpacity activeOpacity={1} style={styles.actionSheetContent}>
              <View style={styles.actionSheetHandle} />
              <Text style={styles.actionSheetHeaderTitle}>Tambah ke Koleksi</Text>
              <Text style={styles.actionSheetHeaderSub}>
                Pilih metode penambahan daftar putar musik
              </Text>

              {/* Option 1: Buat Playlist Baru */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  setIsActionSheetOpen(false);
                  setTimeout(() => setIsCreateModalOpen(true), 200);
                }}
                style={styles.actionOptionItem}
              >
                <View style={[styles.actionOptionIconWrap, { backgroundColor: 'rgba(124, 58, 237, 0.2)' }]}>
                  <ListPlus size={22} color={PALETTE.softHighlight} />
                </View>
                <View style={styles.actionOptionTextGroup}>
                  <Text style={styles.actionOptionTitle}>Buat Playlist Baru</Text>
                  <Text style={styles.actionOptionDesc}>
                    Buat daftar putar lokal baru dan atur lagu sendiri
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Option 2: Lagu Offline */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  setIsActionSheetOpen(false);
                  setViewingLiked(false);
                  setSelectedPlaylist(null);
                  setViewingOffline(true);
                }}
                style={styles.actionOptionItem}
              >
                <View style={[styles.actionOptionIconWrap, { backgroundColor: 'rgba(56, 189, 248, 0.2)' }]}>
                  <ArrowDownToLine size={22} color="#38BDF8" />
                </View>
                <View style={styles.actionOptionTextGroup}>
                  <Text style={styles.actionOptionTitle}>Lagu Offline</Text>
                  <Text style={styles.actionOptionDesc}>
                    Buka dan dengarkan lagu yang tersimpan offline
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Option 3: Impor dari Spotify (Official Spotify Icon) */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  setIsActionSheetOpen(false);
                  setTimeout(() => setIsSpotifyModalOpen(true), 200);
                }}
                style={styles.actionOptionItem}
              >
                <View style={[styles.actionOptionIconWrap, { backgroundColor: 'rgba(29, 185, 84, 0.18)' }]}>
                  <SpotifyLogo size={24} color="#1DB954" />
                </View>
                <View style={styles.actionOptionTextGroup}>
                  <Text style={styles.actionOptionTitle}>Impor dari Spotify</Text>
                  <Text style={styles.actionOptionDesc}>
                    Tempel link playlist Spotify publik & impor semua lagunya
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setIsActionSheetOpen(false)}
                style={styles.actionSheetCancelBtn}
              >
                <Text style={styles.actionSheetCancelText}>Tutup</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        {/* Modal: Buat Playlist Baru */}
        <Modal
          visible={isCreateModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setIsCreateModalOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <GlassCard style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Buat Playlist Baru</Text>
                <TouchableOpacity onPress={() => setIsCreateModalOpen(false)}>
                  <X size={20} color={PALETTE.textMuted} />
                </TouchableOpacity>
              </View>

              <TextInput
                value={newPlaylistName}
                onChangeText={setNewPlaylistName}
                placeholder="Nama Playlist (contoh: Santai Sore)"
                placeholderTextColor={PALETTE.textMuted}
                style={styles.modalInput}
                autoFocus
              />

              <TextInput
                value={newPlaylistDesc}
                onChangeText={setNewPlaylistDesc}
                placeholder="Deskripsi singkat (opsional)"
                placeholderTextColor={PALETTE.textMuted}
                style={[styles.modalInput, { height: 60, textAlignVertical: 'top' }]}
                multiline
              />

              {/* Photo Upload from Device */}
              {newPlaylistCoverUri ? (
                <View style={styles.uploadPreviewRow}>
                  <Image source={{ uri: newPlaylistCoverUri }} style={styles.uploadPreviewImg} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: PALETTE.textPrimary, fontSize: 13, fontWeight: '700' }}>
                      Foto sampul dipilih
                    </Text>
                    <TouchableOpacity
                      onPress={handlePickCoverForNewPlaylist}
                      style={{ marginTop: 3 }}
                    >
                      <Text style={{ color: PALETTE.softHighlight, fontSize: 12, fontWeight: '600' }}>
                        Ganti Foto
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <TouchableOpacity
                    onPress={() => setNewPlaylistCoverUri(null)}
                    style={styles.uploadRemoveBtn}
                  >
                    <Text style={styles.uploadRemoveText}>Hapus</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handlePickCoverForNewPlaylist}
                  style={styles.uploadCoverBtn}
                >
                  <ImagePlus size={18} color={PALETTE.softHighlight} />
                  <Text style={styles.uploadCoverBtnText}>Pilih Foto Sampul dari Galeri</Text>
                </TouchableOpacity>
              )}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  onPress={() => setIsCreateModalOpen(false)}
                  style={styles.modalCancelBtn}
                >
                  <Text style={styles.modalCancelText}>Batal</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={handleCreatePlaylist} style={styles.modalSubmitBtn}>
                  <Check size={16} color="#FFFFFF" />
                  <Text style={styles.modalSubmitText}>Simpan</Text>
                </TouchableOpacity>
              </View>
            </GlassCard>
          </View>
        </Modal>

        {/* Modal: Impor dari Spotify */}
        <Modal
          visible={isSpotifyModalOpen}
          transparent
          animationType="fade"
          onRequestClose={() => {
            if (!isImportingSpotify) setIsSpotifyModalOpen(false);
          }}
        >
          <View style={styles.modalBackdrop}>
            <GlassCard style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Radio size={20} color="#10B981" style={{ marginRight: 8 }} />
                  <Text style={styles.modalTitle}>Impor dari Spotify</Text>
                </View>
                {!isImportingSpotify && (
                  <TouchableOpacity onPress={() => setIsSpotifyModalOpen(false)}>
                    <X size={20} color={PALETTE.textMuted} />
                  </TouchableOpacity>
                )}
              </View>

              <Text style={styles.spotifyModalSub}>
                Buka Spotify → Bagikan Playlist → Salin Tautan (Copy Link), lalu tempel tautan playlist di bawah ini:
              </Text>

              <TextInput
                value={spotifyUrl}
                onChangeText={setSpotifyUrl}
                placeholder="https://open.spotify.com/playlist/..."
                placeholderTextColor={PALETTE.textMuted}
                style={styles.modalInput}
                editable={!isImportingSpotify}
                autoCapitalize="none"
                autoCorrect={false}
              />

              {isImportingSpotify && (
                <View style={styles.importLoadingRow}>
                  <ActivityIndicator size="small" color="#10B981" />
                  <Text style={styles.importStatusText}>{importStatusText}</Text>
                </View>
              )}

              <View style={styles.modalActions}>
                <TouchableOpacity
                  disabled={isImportingSpotify}
                  onPress={() => setIsSpotifyModalOpen(false)}
                  style={[styles.modalCancelBtn, isImportingSpotify && { opacity: 0.4 }]}
                >
                  <Text style={styles.modalCancelText}>Batal</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={isImportingSpotify}
                  onPress={handleImportSpotify}
                  style={[styles.modalSubmitBtn, styles.spotifySubmitBtn, isImportingSpotify && { opacity: 0.6 }]}
                >
                  {isImportingSpotify ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <ExternalLink size={16} color="#FFFFFF" />
                      <Text style={styles.modalSubmitText}>Mulai Impor</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </GlassCard>
          </View>
        </Modal>
      </View>
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 54,
    paddingHorizontal: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  headerTextGroup: {
    flex: 1,
    paddingRight: 12,
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 13,
    color: PALETTE.textMuted,
    marginTop: 4,
  },
  headerPlusBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: PALETTE.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  listContent: {
    paddingBottom: 130,
  },
  gridRow: {
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  squareCardWrap: {
    width: GRID_ITEM_SIZE,
    height: GRID_ITEM_SIZE,
  },
  squareCardInner: {
    width: '100%',
    height: '100%',
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: 'rgba(22, 18, 36, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.2)',
    position: 'relative',
  },
  squareCoverImage: {
    width: '100%',
    height: '100%',
  },
  squareCoverFallback: {
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  squareOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(10, 8, 16, 0.85)',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  squareTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  squareSub: {
    fontSize: 11,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
  squareDeleteBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistDetailHeader: {
    marginBottom: 16,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  backBtnText: {
    fontSize: 14,
    color: PALETTE.softHighlight,
    fontWeight: '600',
    marginLeft: 4,
  },
  playlistHeroCard: {
    flexDirection: 'row',
    backgroundColor: 'rgba(26, 21, 42, 0.7)',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.2)',
    alignItems: 'center',
  },
  playlistHeroImage: {
    width: 86,
    height: 86,
    borderRadius: 14,
  },
  playlistHeroFallback: {
    width: 86,
    height: 86,
    borderRadius: 14,
    backgroundColor: 'rgba(124, 58, 237, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: PALETTE.surfaceBorder,
  },
  playlistHeroInfo: {
    flex: 1,
    marginLeft: 14,
  },
  playlistTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playlistHeroTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: PALETTE.textPrimary,
  },
  editTitleBtn: {
    padding: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(124, 58, 237, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 2,
  },
  editTitleInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: PALETTE.textPrimary,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: PALETTE.softHighlight,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  confirmTitleBtn: {
    padding: 7,
    borderRadius: 8,
    backgroundColor: PALETTE.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTitleBtn: {
    padding: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  playlistHeroDesc: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
  playlistHeroCount: {
    fontSize: 12,
    color: PALETTE.softHighlight,
    marginTop: 4,
    fontWeight: '600',
  },
  playlistHeroImageTouch: {
    position: 'relative',
  },
  changeCoverBadge: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    right: 4,
    backgroundColor: 'rgba(10, 8, 16, 0.85)',
    borderRadius: 8,
    paddingVertical: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  changeCoverText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontWeight: '700',
    marginLeft: 3,
  },
  heroActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    flexWrap: 'wrap',
  },
  heroDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    marginTop: 8,
    marginLeft: 0,
  },
  heroDeleteBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F87171',
    marginLeft: 4,
  },
  uploadCoverBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: 'rgba(167, 139, 250, 0.4)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  uploadCoverBtnText: {
    fontSize: 13,
    color: PALETTE.softHighlight,
    fontWeight: '600',
    marginLeft: 8,
  },
  uploadPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    padding: 10,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.25)',
  },
  uploadPreviewImg: {
    width: 48,
    height: 48,
    borderRadius: 10,
    marginRight: 10,
  },
  uploadRemoveBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  uploadRemoveText: {
    fontSize: 12,
    color: '#F87171',
    fontWeight: '600',
  },
  playAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: PALETTE.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    marginTop: 8,
  },
  playAllBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    marginLeft: 5,
  },
  trackItemWithDelete: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  removeTrackBtn: {
    padding: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  actionSheetContent: {
    backgroundColor: '#181428',
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.25)',
  },
  actionSheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignSelf: 'center',
    marginBottom: 16,
  },
  actionSheetHeaderTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: PALETTE.textPrimary,
  },
  actionSheetHeaderSub: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 4,
    marginBottom: 16,
  },
  actionOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  actionOptionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionOptionTextGroup: {
    flex: 1,
    marginLeft: 14,
  },
  actionOptionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  actionOptionDesc: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
  actionSheetCancelBtn: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  actionSheetCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: PALETTE.textMuted,
  },
  modalContent: {
    padding: 20,
    borderRadius: 22,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: PALETTE.textPrimary,
  },
  spotifyModalSub: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginBottom: 14,
    lineHeight: 18,
  },
  modalInput: {
    backgroundColor: 'rgba(10, 8, 16, 0.8)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.25)',
    color: PALETTE.textPrimary,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    marginBottom: 12,
  },
  importLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingHorizontal: 4,
  },
  importStatusText: {
    fontSize: 12,
    color: '#10B981',
    marginLeft: 8,
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 8,
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginRight: 8,
  },
  modalCancelText: {
    color: PALETTE.textMuted,
    fontWeight: '600',
  },
  modalSubmitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: PALETTE.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  spotifySubmitBtn: {
    backgroundColor: '#10B981',
  },
  modalSubmitText: {
    color: '#FFFFFF',
    fontWeight: '700',
    marginLeft: 6,
  },
  emptyCenterWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCenterText: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.35)',
    fontWeight: '500',
    letterSpacing: 0.5,
  },
});
