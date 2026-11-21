import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  StyleSheet,
  ScrollView,
  Switch,
  Alert,
  TouchableOpacity,
  Modal,
  Dimensions,
  Platform,
  StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import {
  User,
  Camera,
  Trash2,
  Check,
  Heart,
  ListMusic,
  History,
  ChevronRight,
  ChevronLeft,
  X,
  Calendar,
  ImagePlus,
  Pencil,
  Globe,
  Play,
  Music,
  Sparkles,
  Crown,
} from 'lucide-react-native';
import { useProfileStore, initProfileStore } from '../store/useProfileStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { PlayerManager } from '../services/audio/playerManager';
import { DatabaseService } from '../services/storage/database';
import { isDevFounder, activateMasterFounder, activatePartnerQueen } from '../services/security/securityService';
import { TrackMenuModal } from '../components/player/TrackMenuModal';
import { Track } from '../types/music';
import { PALETTE } from '../theme/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
// Strict 16:9 Landscape Aspect Ratio for banner height
const BANNER_ASPECT_HEIGHT = Math.round((SCREEN_WIDTH * 9) / 16);

const BANNER_PRESETS = [
  '#000000', // Hitam / Pure Black
  '#181428', // Dark Obsidian
  '#F472B6', // Discord Pink / Coral
  '#5865F2', // Discord Blurple
  '#7C3AED', // Vemodra Deep Purple
  '#06B6D4', // Cyber Cyan
  '#10B981', // Emerald Green
  '#F59E0B', // Amber Glow
];

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const topInset = Math.max(
    insets.top,
    Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 20
  );

  const { currentTrack, isPlaying, playTrack, openNowPlaying } = usePlayerStore();
  const {
    displayName,
    bio,
    bannerColor,
    bannerImageUri,
    memberSince,
    photoUri,
    stats,
    profileSongs,
    settings,
    updateProfile,
    pickAndSaveProfilePhoto,
    removeProfilePhoto,
    pickAndSaveBannerImage,
    removeBannerImage,
    updateSetting,
    refreshProfileSongs,
  } = useProfileStore();

  const isFocused = useIsFocused();
  const [likedSongsList, setLikedSongsList] = useState<Track[]>([]);

  React.useEffect(() => {
    if (isFocused) {
      refreshProfileSongs();
      DatabaseService.getLikedSongs().then(setLikedSongsList).catch(() => {});
    }
  }, [isFocused, stats.likedCount]);

  // Display songs: strictly songs pinned to profile via "Tampilkan di Profil" (Max 10)
  const displayedSongs = (profileSongs || []).slice(0, 10);

  // Ultra-fast playback: automatically pre-warm profile favorite songs in background
  React.useEffect(() => {
    if (displayedSongs.length > 0) {
      PlayerManager.prewarmTracks(displayedSongs);
    }
  }, [displayedSongs.length]);

  const isEn = settings.language === 'en';

  const [activeTab, setActiveTab] = useState<'main' | 'activity' | 'settings'>('main');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [selectedMenuTrack, setSelectedMenuTrack] = useState<Track | null>(null);

  // Edit form state
  const [editName, setEditName] = useState(displayName);
  const [editBio, setEditBio] = useState(bio);
  const [editBannerColor, setEditBannerColor] = useState(bannerColor);

  const openEditModal = () => {
    setEditName(displayName);
    setEditBio(bio);
    setEditBannerColor(bannerColor);
    setIsEditModalOpen(true);
  };

  const handleSaveProfile = () => {
    updateProfile({
      displayName: editName,
      bio: editBio,
      bannerColor: editBannerColor,
    });
    setIsEditModalOpen(false);
    Alert.alert(
      isEn ? 'Success' : 'Sukses',
      isEn ? 'Profile successfully saved!' : 'Profil berhasil disimpan!'
    );
  };

  const tapCountRef = useRef(0);
  const lastTapTimeRef = useRef(0);

  const handleMemberSinceTap = () => {
    const now = Date.now();
    if (now - lastTapTimeRef.current < 700) {
      tapCountRef.current += 1;
    } else {
      tapCountRef.current = 1;
    }
    lastTapTimeRef.current = now;

    if (tapCountRef.current >= 3) {
      tapCountRef.current = 0;
      Alert.alert(
        'Vemodra Founder Authority 👑',
        'Pilih hak akses eksklusif untuk perangkat ini:',
        [
          {
            text: '👑 Master Founder (Owner)',
            onPress: () => {
              activateMasterFounder();
              initProfileStore();
              Alert.alert('Status Terverifikasi', 'Akun Master Founder (Owner) aktif! Tanggal 19 November 2026 & Badge Mahkota Emas terkunci permanen.');
            },
          },
          {
            text: '👸 Queen Partner',
            onPress: () => {
              activatePartnerQueen();
              initProfileStore();
              Alert.alert('Status Terverifikasi', 'Akun Queen Partner aktif! Tanggal 19 November 2026 & Badge Mahkota Emas terkunci permanen.');
            },
          },
          { text: 'Batal', style: 'cancel' },
        ]
      );
    }
  };

  const handleRemoveFromProfile = async (trackId: string) => {
    try {
      await DatabaseService.removeProfileSong(trackId);
      await refreshProfileSongs();
    } catch (err) {
      console.warn('Failed to remove song from profile:', err);
    }
  };

  const handleClearAllProfileSongs = () => {
    Alert.alert(
      'Hapus Semua Lagu Profil',
      'Apakah Anda yakin ingin menghapus semua lagu dari profil Anda?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Hapus Semua',
          style: 'destructive',
          onPress: async () => {
            await DatabaseService.clearProfileSongs();
            await refreshProfileSongs();
          },
        },
      ]
    );
  };

  const handlePickBanner = async () => {
    const success = await pickAndSaveBannerImage();
    if (success) {
      Alert.alert(
        isEn ? 'Success' : 'Sukses',
        isEn ? 'Banner image successfully updated!' : 'Gambar banner berhasil diperbarui!'
      );
    }
  };

  const handleRemoveBanner = async () => {
    await removeBannerImage();
    Alert.alert(
      isEn ? 'Success' : 'Sukses',
      isEn ? 'Banner image removed, reset to color preset.' : 'Gambar banner dihapus, kembali ke warna preset.'
    );
  };

  // Translations
  const t = {
    memberSince: isEn ? 'Member Since' : 'Bergabung Sejak',
    likedSongs: isEn ? 'Liked Songs' : 'Lagu Favorit',
    songsCount: (c: number) => (isEn ? `${c} Songs` : `${c} Lagu`),
    tabMain: isEn ? 'Main' : 'Utama',
    tabActivity: isEn ? 'Activity' : 'Aktivitas',
    tabSettings: isEn ? 'Settings' : 'Pengaturan',
    activityHeader: isEn ? 'Local Activity Statistics' : 'Statistik Aktivitas Lokal',
    statLiked: isEn ? 'Liked Songs' : 'Lagu Disukai',
    statPlaylists: isEn ? 'Playlists' : 'Daftar Putar',
    statHistory: isEn ? 'Play History' : 'Riwayat Putar',
    managePlaylists: isEn ? 'Manage My Playlists' : 'Kelola Playlist Saya',
    langHeader: isEn ? 'Language' : 'Bahasa',
    selectLangTitle: isEn ? 'Select Language' : 'Pilih Bahasa',
    playbackHeader: isEn ? 'Playback & Caching' : 'Pengaturan Pemutar & Caching',
    gaplessTitle: 'Gapless Playback',
    gaplessDesc: isEn
      ? 'Smooth transition between queue tracks without gaps.'
      : 'Transisi halus tanpa jeda antar lagu di antrean.',
    cachingTitle: isEn ? 'Local Audio Caching' : 'Audio Caching Lokal',
    cachingDesc: isEn
      ? 'Cache recently played music locally to save data.'
      : 'Simpan potongan lagu yang baru diputar agar hemat kuota internet.',
    editProfileTitle: isEn ? 'Edit Profile' : 'Edit Profil',
    avatarSection: isEn ? 'Profile Photo' : 'Foto Profil',
    pickAvatarBtn: isEn ? 'Change Photo from Gallery' : 'Ganti Foto dari Galeri',
    chooseAvatarBtn: isEn ? 'Choose Photo from Gallery' : 'Pilih Foto dari Galeri',
    removeAvatarBtn: isEn ? 'Remove Photo' : 'Hapus Foto',
    bannerSection: isEn ? 'Banner Color' : 'Warna Banner',
    pickBannerBtn: isEn ? 'Choose Banner from Device' : 'Ambil Banner dari Perangkat',
    changeBannerBtn: isEn ? 'Change Banner from Gallery' : 'Ganti Banner dari Galeri',
    usernameLabel: isEn ? 'Username' : 'Username',
    usernamePlaceholder: isEn ? 'Enter your username' : 'Masukkan username Anda',
    bioLabel: isEn ? 'Bio' : 'Bio',
    bioPlaceholder: isEn ? 'Write your profile bio...' : 'Tulis bio profil Anda...',
    saveBtn: isEn ? 'Save Changes' : 'Simpan Perubahan',
    saveQuick: isEn ? 'Save' : 'Simpan',
  };

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Safe Area Spacer so status bar doesn't alter banner aspect ratio */}
        <View style={{ height: topInset, backgroundColor: '#0F0D17' }} />

        {/* 1. Header Banner (Strict True 16:9 Landscape Aspect Ratio) */}
        <View
          style={[
            styles.bannerContainer,
            { backgroundColor: bannerColor },
          ]}
        >
          {bannerImageUri && (
            <Image
              source={{ uri: bannerImageUri }}
              style={styles.bannerImage}
              resizeMode="cover"
            />
          )}

          {/* Top Right: Pure Pencil Icon Button (No Text) */}
          <TouchableOpacity
            onPress={openEditModal}
            style={styles.bannerPencilBtn}
            activeOpacity={0.75}
          >
            <Pencil size={17} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* 2. Avatar Row (Pure PP: no camera badge, no green circle) */}
        <View style={styles.avatarRow}>
          <View style={styles.avatarWrapper}>
            <View style={styles.avatarCircle}>
              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <User size={46} color={PALETTE.softHighlight} />
                </View>
              )}
            </View>
          </View>
        </View>

        {/* 3. User Identity (Username with Gold Crown Badge for verified Founder & Bio below it) */}
        <View style={styles.profileInfoSection}>
          <View style={styles.nameRow}>
            <Text style={styles.displayName}>{displayName}</Text>
            {isDevFounder() && (
              <View style={styles.crownBadgeContainer}>
                <Crown size={18} color="#FFD700" fill="#FFD700" />
              </View>
            )}
          </View>

          {/* Bio text directly below username (only rendered if bio exists) */}
          {bio ? <Text style={styles.bioText}>{bio}</Text> : null}

          {/* 4. Tab Segment Bar: Main | Activity | Settings */}
          <View style={styles.tabsSegment}>
            <TouchableOpacity
              onPress={() => setActiveTab('main')}
              style={[styles.tabSegmentItem, activeTab === 'main' && styles.tabSegmentItemActive]}
            >
              <Text style={[styles.tabSegmentText, activeTab === 'main' && styles.tabSegmentTextActive]}>
                {t.tabMain}
              </Text>
              {activeTab === 'main' && <View style={styles.tabIndicator} />}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setActiveTab('activity')}
              style={[styles.tabSegmentItem, activeTab === 'activity' && styles.tabSegmentItemActive]}
            >
              <Text style={[styles.tabSegmentText, activeTab === 'activity' && styles.tabSegmentTextActive]}>
                {t.tabActivity}
              </Text>
              {activeTab === 'activity' && <View style={styles.tabIndicator} />}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setActiveTab('settings')}
              style={[styles.tabSegmentItem, activeTab === 'settings' && styles.tabSegmentItemActive]}
            >
              <Text style={[styles.tabSegmentText, activeTab === 'settings' && styles.tabSegmentTextActive]}>
                {t.tabSettings}
              </Text>
              {activeTab === 'settings' && <View style={styles.tabIndicator} />}
            </TouchableOpacity>
          </View>

          {/* 5. TAB CONTENT */}
          {activeTab === 'main' && (
            <View style={styles.tabContentContainer}>
              {/* Member Since Section (Triple tap to open Founder Authority) */}
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={handleMemberSinceTap}
                style={styles.memberSinceContainer}
              >
                <Text style={styles.sectionHeaderLabel}>{t.memberSince}</Text>
                <View style={styles.memberSinceRow}>
                  <View style={styles.memberIconCircle}>
                    <Calendar size={14} color="#94A3B8" />
                  </View>
                  <Text style={styles.memberSinceText}>{memberSince}</Text>
                </View>
              </TouchableOpacity>

              {/* Section: Lagu Favorit (Pure Label Header + Horizontal Carousel) */}
              <View style={styles.favoriteSectionContainer}>
                <View style={styles.favoriteHeaderRow}>
                  <Text style={styles.sectionHeaderLabel}>{t.likedSongs}</Text>
                </View>

                {displayedSongs.length > 0 ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.favoriteCarouselContent}
                  >
                    {displayedSongs.map((song, songIndex) => {
                      const isCurrent = currentTrack?.id === song.id;
                      const cardArtwork =
                        song.artwork && !song.artwork.includes('photo-1511671782779-c97d3d27a1d4')
                          ? song.artwork
                          : song.id?.startsWith('yt_')
                          ? `https://i.ytimg.com/vi/${song.id.replace('yt_', '')}/hqdefault.jpg`
                          : 'https://images.unsplash.com/photo-1614613535308-eb5fbd3d2c17?w=500&q=80';

                      return (
                        <TouchableOpacity
                          key={song.id}
                          activeOpacity={0.75}
                          onPressIn={() => PlayerManager.prewarmTrack(song)}
                          onPress={() => {
                            if (songIndex === displayedSongs.length - 1 && displayedSongs.length > 1) {
                              // Rule: User tapped the LAST (10th) song:
                              // Play this song, and randomize the subsequent favorites queue!
                              const otherFavorites = displayedSongs.filter((s) => s.id !== song.id);
                              const shuffledFavorites = [...otherFavorites].sort(() => 0.5 - Math.random());
                              const randomizedQueue = [song, ...shuffledFavorites];
                              playTrack(song, randomizedQueue, 'profile_favorites');
                            } else {
                              // Rule: User tapped earlier in queue (songs 1..9):
                              // Play strictly in sequential order matching favorites queue!
                              playTrack(song, displayedSongs, 'profile_favorites');
                            }
                            openNowPlaying();
                          }}
                          onLongPress={() => setSelectedMenuTrack(song)}
                          style={styles.favoriteCarouselCard}
                        >
                          <View style={styles.favoriteCardImageWrap}>
                            <Image
                              source={{
                                uri: cardArtwork,
                                cache: 'force-cache',
                              }}
                              style={styles.favoriteCardImage}
                            />
                            {/* Play overlay button on bottom right of artwork */}
                            <View
                              style={[
                                styles.cardPlayBadge,
                                isCurrent && isPlaying && styles.cardPlayBadgeActive,
                              ]}
                            >
                              <Play size={11} color="#FFFFFF" fill="#FFFFFF" style={{ marginLeft: 1 }} />
                            </View>
                          </View>
                          <Text numberOfLines={1} style={styles.favoriteCardTitle}>
                            {song.title}
                          </Text>
                          <Text numberOfLines={1} style={styles.favoriteCardArtist}>
                            {song.artist}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                ) : (
                  <View style={styles.emptyFavoriteCard}>
                    <Text style={styles.emptyFavoriteSubtitle}>
                      Anda belum menambahkan lagu favorit
                    </Text>
                  </View>
                )}
              </View>
            </View>
          )}

          {activeTab === 'activity' && (
            <View style={styles.tabContentContainer}>
              <Text style={styles.sectionHeaderLabel}>{t.activityHeader}</Text>

              <View style={styles.statsGrid}>
                <View style={styles.statBox}>
                  <View style={[styles.statIconBadge, { backgroundColor: 'rgba(239, 68, 68, 0.2)' }]}>
                    <Heart size={18} color="#EF4444" />
                  </View>
                  <Text style={styles.statValue}>{stats.likedCount}</Text>
                  <Text style={styles.statLabel}>{t.statLiked}</Text>
                </View>

                <View style={styles.statBox}>
                  <View style={[styles.statIconBadge, { backgroundColor: 'rgba(124, 58, 237, 0.2)' }]}>
                    <ListMusic size={18} color="#C4B5FD" />
                  </View>
                  <Text style={styles.statValue}>{stats.playlistCount}</Text>
                  <Text style={styles.statLabel}>{t.statPlaylists}</Text>
                </View>

                <View style={styles.statBox}>
                  <View style={[styles.statIconBadge, { backgroundColor: 'rgba(59, 130, 246, 0.2)' }]}>
                    <History size={18} color="#60A5FA" />
                  </View>
                  <Text style={styles.statValue}>{stats.playedHistoryCount}</Text>
                  <Text style={styles.statLabel}>{t.statHistory}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.discordCard, { marginTop: 14 }]}
                activeOpacity={0.7}
                onPress={() => navigation.navigate('Koleksi', { initialTab: 'playlists' })}
              >
                <View style={styles.cardRowBetween}>
                  <Text style={styles.cardTitle}>{t.managePlaylists}</Text>
                  <ChevronRight size={18} color="#64748B" />
                </View>
              </TouchableOpacity>
            </View>
          )}

          {activeTab === 'settings' && (
            <View style={styles.tabContentContainer}>
              {/* 1. Feature: Bahasa (Harus dipencet dulu baru bisa diubah) */}
              <Text style={styles.sectionHeaderLabel}>{t.langHeader}</Text>
              <TouchableOpacity
                style={[styles.discordCard, styles.langPickerRow]}
                activeOpacity={0.75}
                onPress={() => setIsLangModalOpen(true)}
              >
                <View style={styles.langLeft}>
                  <View
                    style={[
                      styles.langIconCircle,
                      { backgroundColor: 'rgba(124, 58, 237, 0.2)' },
                    ]}
                  >
                    <Globe size={18} color={PALETTE.softHighlight} />
                  </View>
                  <View>
                    <Text style={styles.cardTitle}>Bahasa</Text>
                    <Text style={styles.langSubLabel}>
                      {settings.language === 'en' ? 'English (US)' : 'Bahasa Indonesia'}
                    </Text>
                  </View>
                </View>
                <View style={styles.langRight}>
                  <View style={styles.langBadge}>
                    <Text style={styles.langBadgeText}>
                      {settings.language === 'en' ? 'EN' : 'ID'}
                    </Text>
                  </View>
                  <ChevronRight size={18} color="#94A3B8" />
                </View>
              </TouchableOpacity>

              {/* 2. Audio & Playback Settings */}
              <Text style={[styles.sectionHeaderLabel, { marginTop: 18 }]}>
                {t.playbackHeader}
              </Text>

              <View style={styles.discordCard}>
                <View style={styles.settingRow}>
                  <View style={styles.settingInfo}>
                    <Text style={styles.settingLabel}>{t.gaplessTitle}</Text>
                    <Text style={styles.settingDesc}>{t.gaplessDesc}</Text>
                  </View>
                  <Switch
                    value={settings.gaplessPlayback}
                    onValueChange={(val) => updateSetting('gaplessPlayback', val)}
                    trackColor={{ false: '#26203B', true: PALETTE.primary }}
                    thumbColor={settings.gaplessPlayback ? PALETTE.softHighlight : '#64748B'}
                  />
                </View>

                <View style={[styles.settingRow, { borderBottomWidth: 0 }]}>
                  <View style={styles.settingInfo}>
                    <Text style={styles.settingLabel}>{t.cachingTitle}</Text>
                    <Text style={styles.settingDesc}>{t.cachingDesc}</Text>
                  </View>
                  <Switch
                    value={settings.audioCaching}
                    onValueChange={(val) => updateSetting('audioCaching', val)}
                    trackColor={{ false: '#26203B', true: PALETTE.primary }}
                    thumbColor={settings.audioCaching ? PALETTE.softHighlight : '#64748B'}
                  />
                </View>
              </View>
            </View>
          )}
        </View>
      </ScrollView>

      {/* 6. EDIT PROFILE MODAL - FULL SCREEN OVERLAY ("Full Timpa Layar") */}
      <Modal
        visible={isEditModalOpen}
        animationType="slide"
        transparent={false}
        statusBarTranslucent={true}
        onRequestClose={() => setIsEditModalOpen(false)}
      >
        <View style={[styles.editFullScreenRoot, { paddingTop: topInset }]}>
          {/* Snug Full-Screen Top Header */}
          <View style={styles.editFullScreenHeader}>
            <TouchableOpacity
              onPress={() => setIsEditModalOpen(false)}
              style={styles.editBackBtn}
              activeOpacity={0.7}
              accessibilityLabel="Kembali"
            >
              <ChevronLeft size={22} color="#FFFFFF" />
            </TouchableOpacity>

            <Text style={styles.editFullScreenTitle}>{t.editProfileTitle}</Text>

            <TouchableOpacity
              onPress={handleSaveProfile}
              style={styles.editHeaderSaveBtn}
              activeOpacity={0.8}
            >
              <Text style={styles.editHeaderSaveBtnText}>{t.saveQuick}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.editFullScreenScroll}
          >
            {/* 1. Banner Section (Paling Atas) */}
            <Text style={[styles.inputLabel, { marginTop: 4 }]}>{t.bannerSection}</Text>

            {/* Live 16:9 Banner Preview */}
            <View
              style={[
                styles.modalBannerPreview,
                { backgroundColor: editBannerColor },
              ]}
            >
              {bannerImageUri && (
                <Image
                  source={{ uri: bannerImageUri }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                />
              )}
              <View style={styles.bannerRatioBadge}>
                <Text style={styles.bannerRatioText}>16:9</Text>
              </View>
            </View>
            <View style={styles.bannerColorRow}>
              {BANNER_PRESETS.map((color) => (
                <TouchableOpacity
                  key={color}
                  onPress={() => {
                    setEditBannerColor(color);
                    if (bannerImageUri) removeBannerImage();
                  }}
                  style={[
                    styles.colorDot,
                    { backgroundColor: color },
                    editBannerColor === color && !bannerImageUri && styles.colorDotSelected,
                  ]}
                >
                  {editBannerColor === color && !bannerImageUri && (
                    <Check size={14} color="#FFFFFF" strokeWidth={3} />
                  )}
                </TouchableOpacity>
              ))}
            </View>

            {/* Banner from Gallery */}
            <View style={styles.bannerGalleryRow}>
              <TouchableOpacity
                onPress={handlePickBanner}
                style={styles.pickBannerBtn}
                activeOpacity={0.7}
              >
                <ImagePlus size={16} color="#FFFFFF" />
                <Text style={styles.pickBannerBtnText}>
                  {bannerImageUri ? t.changeBannerBtn : t.pickBannerBtn}
                </Text>
              </TouchableOpacity>

              {bannerImageUri && (
                <TouchableOpacity
                  onPress={handleRemoveBanner}
                  style={styles.removeBannerBtn}
                  activeOpacity={0.7}
                >
                  <Trash2 size={16} color="#EF4444" />
                </TouchableOpacity>
              )}
            </View>

            {/* 2. Photo Avatar Edit Section */}
            <Text style={styles.inputLabel}>{t.avatarSection}</Text>
            <View style={styles.editAvatarRow}>
              <View style={styles.editAvatarPreviewCircle}>
                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={styles.avatarImage} />
                ) : (
                  <View style={styles.avatarPlaceholder}>
                    <User size={32} color={PALETTE.softHighlight} />
                  </View>
                )}
              </View>

              <View style={styles.editAvatarActions}>
                <TouchableOpacity
                  onPress={pickAndSaveProfilePhoto}
                  style={styles.pickAvatarBtn}
                  activeOpacity={0.7}
                >
                  <Camera size={15} color="#FFFFFF" />
                  <Text style={styles.pickAvatarBtnText}>
                    {photoUri ? t.pickAvatarBtn : t.chooseAvatarBtn}
                  </Text>
                </TouchableOpacity>

                {photoUri && (
                  <TouchableOpacity
                    onPress={removeProfilePhoto}
                    style={styles.removeAvatarBtn}
                    activeOpacity={0.7}
                  >
                    <Trash2 size={15} color="#EF4444" />
                    <Text style={styles.removeAvatarBtnText}>{t.removeAvatarBtn}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* 3. Username Input */}
            <Text style={styles.inputLabel}>{t.usernameLabel}</Text>
            <TextInput
              value={editName}
              onChangeText={setEditName}
              placeholder={t.usernamePlaceholder}
              placeholderTextColor="#64748B"
              style={styles.textInput}
              maxLength={30}
            />

            {/* 4. Bio Input */}
            <Text style={styles.inputLabel}>{t.bioLabel}</Text>
            <TextInput
              value={editBio}
              onChangeText={setEditBio}
              placeholder={t.bioPlaceholder}
              placeholderTextColor="#64748B"
              style={[styles.textInput, styles.textArea]}
              multiline
              numberOfLines={3}
              maxLength={160}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* 7. LANGUAGE SELECTION MODAL */}
      <Modal
        visible={isLangModalOpen}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setIsLangModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={() => setIsLangModalOpen(false)}
          />
          <View style={styles.langModalCard}>
            <View style={styles.langModalHeader}>
              <Text style={styles.langModalTitle}>{t.selectLangTitle}</Text>
              <TouchableOpacity onPress={() => setIsLangModalOpen(false)}>
                <X size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* Opsi 1: Bahasa Indonesia */}
            <TouchableOpacity
              style={[
                styles.langOptionItem,
                settings.language === 'id' && styles.langOptionItemActive,
              ]}
              onPress={() => {
                updateSetting('language', 'id');
                setIsLangModalOpen(false);
              }}
              activeOpacity={0.7}
            >
              <View style={styles.langOptionRow}>
                <Text style={styles.flagEmoji}>🇮🇩</Text>
                <View>
                  <Text style={styles.langOptionText}>Bahasa Indonesia</Text>
                  <Text style={styles.langOptionSub}>Indonesia (ID)</Text>
                </View>
              </View>
              {settings.language === 'id' && (
                <View style={styles.langCheckBadge}>
                  <Check size={14} color="#FFFFFF" strokeWidth={3} />
                </View>
              )}
            </TouchableOpacity>

            {/* Opsi 2: English */}
            <TouchableOpacity
              style={[
                styles.langOptionItem,
                settings.language === 'en' && styles.langOptionItemActive,
              ]}
              onPress={() => {
                updateSetting('language', 'en');
                setIsLangModalOpen(false);
              }}
              activeOpacity={0.7}
            >
              <View style={styles.langOptionRow}>
                <Text style={styles.flagEmoji}>🇺🇸</Text>
                <View>
                  <Text style={styles.langOptionText}>English</Text>
                  <Text style={styles.langOptionSub}>English (US)</Text>
                </View>
              </View>
              {settings.language === 'en' && (
                <View style={styles.langCheckBadge}>
                  <Check size={14} color="#FFFFFF" strokeWidth={3} />
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      {/* 8. TRACK MENU MODAL (For 3-dots actions on profile songs) */}
      <TrackMenuModal
        track={selectedMenuTrack}
        visible={Boolean(selectedMenuTrack)}
        onClose={() => {
          setSelectedMenuTrack(null);
          refreshProfileSongs();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#0F0D17',
  },
  scrollContent: {
    paddingBottom: 130,
  },
  bannerContainer: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
    overflow: 'hidden',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  modalBannerPreview: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    position: 'relative',
  },
  bannerRatioBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  bannerRatioText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  bannerPencilBtn: {
    position: 'absolute',
    top: 12,
    right: 14,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 4,
    zIndex: 10,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 18,
    marginTop: -44,
  },
  avatarWrapper: {
    position: 'relative',
    width: 86,
    height: 86,
  },
  avatarCircle: {
    width: 86,
    height: 86,
    borderRadius: 43,
    backgroundColor: '#1E1B2E',
    borderWidth: 4,
    borderColor: '#0F0D17',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E1B2E',
  },
  profileInfoSection: {
    paddingHorizontal: 18,
    marginTop: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  crownBadgeContainer: {
    backgroundColor: 'rgba(255, 215, 0, 0.15)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
    elevation: 3,
  },
  displayName: {
    fontSize: 24,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  bioText: {
    fontSize: 13.5,
    color: '#CBD5E1',
    marginTop: 6,
    lineHeight: 18,
  },
  tabsSegment: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 18,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  tabSegmentItem: {
    paddingVertical: 10,
    marginRight: 24,
    position: 'relative',
  },
  tabSegmentItemActive: {},
  tabSegmentText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  tabSegmentTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  tabIndicator: {
    position: 'absolute',
    bottom: -1,
    left: 0,
    right: 0,
    height: 2.5,
    backgroundColor: '#5865F2',
    borderRadius: 2,
  },
  tabContentContainer: {
    marginTop: 16,
  },
  discordCard: {
    backgroundColor: '#171424',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  cardRowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  memberSinceContainer: {
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  sectionHeaderLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  memberSinceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  memberIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#1E1B2E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberSinceText: {
    fontSize: 13,
    color: '#E2E8F0',
    fontWeight: '600',
  },
  favoriteSectionContainer: {
    marginTop: 18,
    marginBottom: 8,
    width: '100%',
  },
  favoriteHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingHorizontal: 2,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  seeAllText: {
    fontSize: 12,
    color: '#A78BFA',
    fontWeight: '600',
  },
  favoriteCarouselContent: {
    gap: 12,
    paddingRight: 24,
    paddingBottom: 4,
  },
  favoriteCarouselCard: {
    width: 108,
  },
  favoriteCardImageWrap: {
    width: 108,
    height: 108,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#1A162B',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  favoriteCardImage: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
  },
  cardPlayBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardPlayBadgeActive: {
    backgroundColor: '#7C3AED',
  },
  cardRemoveBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 5,
  },
  clearProfileHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  clearProfileHeaderText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F87171',
  },
  favoriteCardTitle: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
  },
  favoriteCardArtist: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  emptyFavoriteCard: {
    backgroundColor: '#161324',
    borderRadius: 12,
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  emptyFavoriteSubtitle: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  cardRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    gap: 5,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FCA5A5',
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#171424',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  statIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  statLabel: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
    textAlign: 'center',
  },
  // Bahasa Picker Row
  langPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  langLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  langIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langSubLabel: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  langRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  langBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  langBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: PALETTE.softHighlight,
  },
  // Language Selection Modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
  },
  langModalCard: {
    backgroundColor: '#171424',
    borderRadius: 20,
    padding: 20,
    width: '88%',
    maxWidth: 360,
    alignSelf: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  langModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  langModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  langOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
  },
  langOptionItemActive: {
    backgroundColor: 'rgba(124, 58, 237, 0.18)',
    borderColor: PALETTE.primary,
  },
  langOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  flagEmoji: {
    fontSize: 22,
  },
  langOptionText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  langOptionSub: {
    fontSize: 11.5,
    color: '#94A3B8',
    marginTop: 1,
  },
  langCheckBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: PALETTE.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  settingInfo: {
    flex: 1,
    marginRight: 12,
  },
  settingLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#F8FAFC',
  },
  settingDesc: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  // Full Screen Edit Profile Modal Styles ("Full Timpa Layar")
  editFullScreenRoot: {
    flex: 1,
    backgroundColor: '#0F0D17',
  },
  editFullScreenHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  editBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editFullScreenTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  editHeaderSaveBtn: {
    backgroundColor: '#5865F2',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
  },
  editHeaderSaveBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  editFullScreenScroll: {
    padding: 20,
    paddingBottom: 50,
  },
  editAvatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 8,
    marginTop: 6,
  },
  editAvatarPreviewCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#1E1B2E',
    borderWidth: 2,
    borderColor: '#332E47',
    overflow: 'hidden',
  },
  editAvatarActions: {
    flex: 1,
    gap: 8,
  },
  pickAvatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E1B2E',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    gap: 6,
  },
  pickAvatarBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  removeAvatarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    gap: 6,
  },
  removeAvatarBtnText: {
    color: '#EF4444',
    fontSize: 12,
    fontWeight: '600',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    marginTop: 14,
  },
  bannerColorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 8,
  },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  colorDotSelected: {
    borderColor: '#FFFFFF',
    transform: [{ scale: 1.1 }],
  },
  bannerGalleryRow: {
    flexDirection: 'row',
    gap: 10,
    marginVertical: 6,
  },
  pickBannerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E1B2E',
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    gap: 8,
  },
  pickBannerBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  removeBannerBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  textInput: {
    backgroundColor: '#1E1B2E',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#FFFFFF',
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.10)',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  saveProfileBtn: {
    backgroundColor: '#5865F2',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 26,
    shadowColor: '#5865F2',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 5,
  },
  saveProfileBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
