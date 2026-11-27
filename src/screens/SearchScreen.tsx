import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  FlatList,
  Keyboard,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import {
  Search,
  X,
  Disc3,
  Disc,
  Music,
  ChevronLeft,
  Play,
  CheckCircle2,
  Users,
  Layers,
} from 'lucide-react-native';
import { GradientBackground } from '../components/common/GradientBackground';
import { TrackListItem } from '../components/player/TrackListItem';
import { TrackListSkeleton } from '../components/common/SkeletonLoader';
import { TactileButton } from '../components/common/TactileButton';
import { TrackMenuModal } from '../components/player/TrackMenuModal';
import { PlayerManager } from '../services/audio/playerManager';
import {
  MusicSearchService,
  AlbumItem,
  ArtistItem,
} from '../services/metadata/musicSearchService';
import { usePlayerStore } from '../store/usePlayerStore';
import { useArtistStore } from '../store/useArtistStore';
import { useProfileStore } from '../store/useProfileStore';
import { Track } from '../types/music';
import { PALETTE } from '../theme/colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GENRE_CARD_WIDTH = (SCREEN_WIDTH - 32 - 12) / 2;

interface GenreCategory {
  id: string;
  title: string;
  query: string;
  color: string;
  subtitle: string;
}

const EXPLORE_GENRES: GenreCategory[] = [
  { id: 'g_indo', title: 'Musik Indonesia', query: 'lagu indonesia hits pop', color: '#DC2626', subtitle: 'Populer Lokal' },
  { id: 'g_new', title: 'Rilis Baru', query: 'lagu rilis baru trending', color: '#7C3AED', subtitle: 'Lagu Terkini' },
  { id: 'g_kpop', title: 'K-Pop', query: 'kpop trending hits', color: '#EC4899', subtitle: 'Top Idols' },
  { id: 'g_galau', title: 'Lagu Galau', query: 'lagu galau sedih indonesia', color: '#1E40AF', subtitle: 'Bikin Baper' },
  { id: 'g_mobil', title: 'Untuk di Mobil', query: 'lagu enak buat nyetir di mobil', color: '#EA580C', subtitle: 'Roadtrip Enak' },
  { id: 'g_indie', title: 'Indie', query: 'indie indonesia hits santai', color: '#059669', subtitle: 'Alternatif Santai' },
  { id: 'g_mood', title: 'Mood Booster', query: 'mood booster upbeat happy songs', color: '#D97706', subtitle: 'Penyemangat Hari' },
  { id: 'g_tidur', title: 'Tidur & Santai', query: 'lofi sleep chill acoustic relaxing', color: '#4338CA', subtitle: 'Rehat Tenang' },
  { id: 'g_old', title: 'Lagu Old', query: 'lagu nostalgia 90an 2000an', color: '#B45309', subtitle: '90s & 2000s Hits' },
  { id: 'g_jazz', title: 'Jazz', query: 'smooth jazz cafe instrumental', color: '#0F766E', subtitle: 'Kopi & Suasana' },
  { id: 'g_cinta', title: 'Lagu Cinta', query: 'lagu romantis cinta baper', color: '#E11D48', subtitle: 'Manis & Romantis' },
  { id: 'g_metal', title: 'Metal & Rock', query: 'metal rock hits metallica', color: '#334155', subtitle: 'Distorsi Tinggi' },
  { id: 'g_anime', title: 'Anime & J-Pop', query: 'anime ost j-pop opening', color: '#8B5CF6', subtitle: 'Soundtrack Jepang' },
  { id: 'g_gaming', title: 'Gaming & EDM', query: 'gaming edm nocopyright electronic', color: '#0891B2', subtitle: 'Elektronik & Beat' },
  { id: 'g_klasik', title: 'Klasik & Akustik', query: 'classical piano acoustic instrumental', color: '#1E293B', subtitle: 'Akustik Lembut' },
  { id: 'g_senja', title: 'Kopi & Senja', query: 'lagu kopi senja sore santai', color: '#854D0E', subtitle: 'Vibes Sore Santai' },
  { id: 'g_hujan', title: 'Hujan & Syahdu', query: 'lagu hujan syahdu akustik', color: '#2563EB', subtitle: 'Teman Rintik Hujan' },
  { id: 'g_workout', title: 'Workout & Olahraga', query: 'workout gym running high energy', color: '#4D7C0F', subtitle: 'Semangat Bergerak' },
];

export const SearchScreen: React.FC = () => {
  const { openArtist } = useArtistStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<AlbumItem[]>([]);
  const [artists, setArtists] = useState<ArtistItem[]>([]);
  const [initialRandomTracks, setInitialRandomTracks] = useState<Track[]>([]);
  const [isLoadingInitial, setIsLoadingInitial] = useState(false);

  // Selected Artist Profile state (Spotify Style Fullscreen)
  const [selectedArtist, setSelectedArtist] = useState<{
    id: string;
    name: string;
    artwork: string;
    tracks: Track[];
    albums: AlbumItem[];
  } | null>(null);
  const [isLoadingArtist, setIsLoadingArtist] = useState(false);

  // Selected Album Detail state (Spotify Style Fullscreen)
  const [selectedAlbum, setSelectedAlbum] = useState<{
    title: string;
    artist: string;
    artwork: string;
    tracks: Track[];
  } | null>(null);
  const [isLoadingAlbum, setIsLoadingAlbum] = useState(false);
  const [previousArtist, setPreviousArtist] = useState<any>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [selectedMenuTrack, setSelectedMenuTrack] = useState<Track | null>(null);

  const debounceTimerRef = useRef<any>(null);
  const { currentTrack, isPlaying, playTrack } = usePlayerStore();
  const { refreshProfileSongs } = useProfileStore();

  useEffect(() => {
    loadInitialDiscover();
  }, []);

  const loadInitialDiscover = async () => {
    try {
      setIsLoadingInitial(true);
      const tracks = await MusicSearchService.getTrendingTracks();
      if (Array.isArray(tracks) && tracks.length > 0) {
        const shuffled = [...tracks].sort(() => 0.5 - Math.random());
        const initial = shuffled.slice(0, 5);
        setInitialRandomTracks(initial);
        PlayerManager.prewarmTracks(initial);
      }
    } catch (e) {
      console.warn('Failed to load initial tracks in SearchScreen:', e);
    } finally {
      setIsLoadingInitial(false);
    }
  };

  const performSearch = async (searchText: string) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    const trimmed = searchText.trim();
    if (trimmed.length === 0) {
      setResults([]);
      setAlbums([]);
      setArtists([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const searchRes = await MusicSearchService.searchWithAlbums(trimmed);
      setResults(searchRes.tracks);
      setAlbums(searchRes.albums);
      setArtists(searchRes.artists);
    } catch (err) {
      console.warn('Search error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const executeSearch = (searchText: string) => {
    setQuery(searchText);
    setSelectedAlbum(null);
    setSelectedArtist(null);
    setPreviousArtist(null);

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (searchText.trim().length === 0) {
      setResults([]);
      setAlbums([]);
      setArtists([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    debounceTimerRef.current = setTimeout(() => {
      performSearch(searchText);
    }, 200);
  };

  const handleSearchChange = (text: string) => {
    executeSearch(text);
  };

  // Open Spotify-style Artist Profile (Full Screen)
  const handleSelectArtist = (artist: { id?: string; name: string; artwork?: string }) => {
    openArtist(artist.name, artist.id);
  };

  // Open Album Detail without getting stuck (Full Screen)
  const handleSelectAlbum = async (album: AlbumItem) => {
    setIsLoadingAlbum(true);
    if (selectedArtist) {
      setPreviousArtist(selectedArtist);
      setSelectedArtist(null);
    }

    try {
      const albumData = await MusicSearchService.getAlbumTracks(album.id, album.title, album.artist);
      if (albumData && albumData.tracks && albumData.tracks.length > 0) {
        setSelectedAlbum(albumData);
        PlayerManager.prewarmTracks(albumData.tracks);
      } else {
        const searchRes = await MusicSearchService.searchWithAlbums(`${album.title} ${album.artist}`);
        setSelectedAlbum({
          title: album.title,
          artist: album.artist,
          artwork: album.artwork,
          tracks: searchRes.tracks,
        });
        if (searchRes.tracks && searchRes.tracks.length > 0) {
          PlayerManager.prewarmTracks(searchRes.tracks);
        }
      }
    } catch (e) {
      console.warn('Failed to load album:', e);
      setSelectedAlbum({
        title: album.title,
        artist: album.artist,
        artwork: album.artwork,
        tracks: [],
      });
    } finally {
      setIsLoadingAlbum(false);
    }
  };

  const handleBackFromAlbum = () => {
    setSelectedAlbum(null);
    if (previousArtist) {
      setSelectedArtist(previousArtist);
      setPreviousArtist(null);
    }
  };

  const handlePlayAllArtist = () => {
    if (selectedArtist && selectedArtist.tracks.length > 0) {
      playTrack(selectedArtist.tracks[0], selectedArtist.tracks, 'catalog');
    }
  };

  const handlePlayAllAlbum = () => {
    if (selectedAlbum && selectedAlbum.tracks.length > 0) {
      playTrack(selectedAlbum.tracks[0], selectedAlbum.tracks, 'album');
    }
  };

  const clearSearch = () => {
    setQuery('');
    setResults([]);
    setAlbums([]);
    setArtists([]);
    setSelectedAlbum(null);
    setSelectedArtist(null);
    setPreviousArtist(null);
    setIsLoading(false);
    Keyboard.dismiss();
  };

  return (
    <GradientBackground preset="midnightFade">
      <View style={styles.container}>
        {/* Fullscreen Overlay 1: Spotify-Style Artist Profile Screen (TIMPA FULL) */}
        {selectedArtist ? (
          <View style={{ flex: 1 }}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={() => setSelectedArtist(null)}
              style={styles.backBtn}
            >
              <ChevronLeft size={22} color={PALETTE.softHighlight} />
              <Text style={styles.backBtnText}>Kembali ke Pencarian</Text>
            </TouchableOpacity>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
              {/* Artist Visual Hero Header */}
              <View style={styles.artistHeroBanner}>
                <Image source={{ uri: selectedArtist.artwork }} style={styles.artistHeroBannerImage} />
                <View style={styles.artistHeroOverlay}>
                  <View style={styles.verifiedRow}>
                    <CheckCircle2 size={16} color="#38BDF8" fill="#38BDF8" />
                    <Text style={styles.verifiedText}>Artis Terverifikasi</Text>
                  </View>

                  <Text style={styles.artistHeroTitle}>{selectedArtist.name}</Text>
                  <Text style={styles.artistHeroSub}>
                    {selectedArtist.tracks.length} Lagu Populer • Jutaan Pendengar Bulanan
                  </Text>

                  {/* Play All Button */}
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={handlePlayAllArtist}
                    style={styles.artistPlayBtn}
                  >
                    <Play size={18} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.artistPlayBtnText}>Putar Semua</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Section: Popular Songs */}
              <View style={styles.sectionHeaderRow}>
                <Music size={18} color={PALETTE.softHighlight} />
                <Text style={styles.sectionHeaderTitle}>Lagu Populer</Text>
              </View>

              {selectedArtist.tracks.map((item, index) => {
                const isActive = currentTrack?.id === item.id;
                return (
                  <View key={item.id} style={styles.artistTrackRow}>
                    <Text style={styles.trackIndexNumber}>{index + 1}</Text>
                    <View style={{ flex: 1 }}>
                      <TrackListItem
                        track={item}
                        isActive={isActive}
                        isPlaying={isActive && isPlaying}
                        onPress={() => playTrack(item, selectedArtist.tracks, 'catalog')}
                        onMorePress={(t) => setSelectedMenuTrack(t)}
                      />
                    </View>
                  </View>
                );
              })}

              {/* Section: Albums if available */}
              {selectedArtist.albums.length > 0 && (
                <View style={{ marginTop: 24 }}>
                  <View style={styles.sectionHeaderRow}>
                    <Disc size={18} color={PALETTE.softHighlight} />
                    <Text style={styles.sectionHeaderTitle}>Album & Diskografi</Text>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.albumsScroll}
                  >
                    {selectedArtist.albums.map((album) => (
                      <TouchableOpacity
                        key={album.id}
                        activeOpacity={0.8}
                        onPress={() => handleSelectAlbum(album)}
                        style={styles.albumCard}
                      >
                        <Image source={{ uri: album.artwork }} style={styles.albumCardImage} />
                        <Text numberOfLines={1} style={styles.albumCardTitle}>
                          {album.title}
                        </Text>
                        <Text numberOfLines={1} style={styles.albumCardSubtitle}>
                          {album.year}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}
            </ScrollView>
          </View>
        ) : selectedAlbum ? (
          /* Fullscreen Overlay 2: Selected Album Detail View (TIMPA FULL) */
          <View style={styles.albumDetailContainer}>
            <TouchableOpacity
              activeOpacity={0.7}
              onPress={handleBackFromAlbum}
              style={styles.backBtn}
            >
              <ChevronLeft size={22} color={PALETTE.softHighlight} />
              <Text style={styles.backBtnText}>
                {previousArtist ? `Kembali ke ${previousArtist.name}` : 'Kembali ke Pencarian'}
              </Text>
            </TouchableOpacity>

            <View style={styles.albumDetailHeader}>
              <Image source={{ uri: selectedAlbum.artwork }} style={styles.albumDetailImage} />
              <View style={styles.albumDetailInfo}>
                <Text numberOfLines={2} style={styles.albumDetailTitle}>
                  {selectedAlbum.title}
                </Text>
                <Text style={styles.albumDetailArtist}>{selectedAlbum.artist}</Text>
                <Text style={styles.albumDetailCount}>
                  {selectedAlbum.tracks.length} Lagu dalam album
                </Text>

                {selectedAlbum.tracks.length > 0 && (
                  <TouchableOpacity
                    activeOpacity={0.8}
                    onPress={handlePlayAllAlbum}
                    style={[styles.artistPlayBtn, { marginTop: 10, alignSelf: 'flex-start' }]}
                  >
                    <Play size={16} color="#FFFFFF" fill="#FFFFFF" />
                    <Text style={styles.artistPlayBtnText}>Putar Semua</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <FlatList
              data={selectedAlbum.tracks}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const isActive = currentTrack?.id === item.id;
                return (
                  <TrackListItem
                    track={item}
                    isActive={isActive}
                    isPlaying={isActive && isPlaying}
                    onPress={() => playTrack(item, selectedAlbum.tracks, 'album')}
                    onMorePress={(t) => setSelectedMenuTrack(t)}
                  />
                );
              }}
            />
          </View>
        ) : (
          /* Standard Search Screen: Title, Subtitle, Search Bar, Discover & Search Results */
          <>
            <Text style={styles.screenTitle}>Cari Musik & Artis</Text>
            <Text style={styles.screenSubtitle}>
              Katalog lengkap artis, lagu, dan album.
            </Text>

            {/* Search Bar */}
            <View style={styles.searchBarWrapper}>
              <Search size={20} color={PALETTE.softHighlight} style={styles.searchIcon} />
              <TextInput
                value={query}
                onChangeText={handleSearchChange}
                placeholder="Cari lagu anda.."
                placeholderTextColor={PALETTE.textMuted}
                style={styles.searchInput}
                returnKeyType="search"
                onSubmitEditing={() => performSearch(query)}
                autoCorrect={false}
              />
              {query.length > 0 && (
                <TactileButton onPress={clearSearch} style={styles.clearBtn}>
                  <X size={18} color={PALETTE.textMuted} />
                </TactileButton>
              )}
            </View>

            {query.length === 0 ? (
              /* Initial Discover (Langsung Lagu Rekomendasi Hari Ini + Kotak-Kotak Pilihan Genre) */
              <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.initialScroll}
              >
                {/* 1. Lagu Rekomendasi Hari Ini (Directly under search bar, no number '5') */}
                <View style={styles.initialTracksSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Music size={17} color={PALETTE.softHighlight} />
                    <Text style={styles.sectionHeaderTitle}>Lagu Rekomendasi Hari Ini</Text>
                  </View>

                  {isLoadingInitial ? (
                    <TrackListSkeleton />
                  ) : (
                    initialRandomTracks.map((item) => {
                      const isActive = currentTrack?.id === item.id;
                      return (
                        <TrackListItem
                          key={item.id}
                          track={item}
                          isActive={isActive}
                          isPlaying={isActive && isPlaying}
                          onPress={() => playTrack(item, initialRandomTracks, 'catalog')}
                          onMorePress={(t) => setSelectedMenuTrack(t)}
                        />
                      );
                    })
                  )}
                </View>

                {/* 2. Kotak-Kotak Pilihan Genre & Mood (Clean Spotify Browse Grid, No AI Slop Stars) */}
                <View style={styles.genresSection}>
                  <View style={styles.sectionHeaderRow}>
                    <Layers size={17} color={PALETTE.softHighlight} />
                    <Text style={styles.sectionHeaderTitle}>Jelajahi Genre & Suasana</Text>
                  </View>

                  <View style={styles.genresGrid}>
                    {EXPLORE_GENRES.map((cat) => (
                      <TouchableOpacity
                        key={cat.id}
                        activeOpacity={0.82}
                        onPress={() => executeSearch(cat.query)}
                        style={[styles.genreCard, { backgroundColor: cat.color }]}
                      >
                        <View style={styles.genreCardContent}>
                          <Text style={styles.genreCardTitle}>{cat.title}</Text>
                          <Text style={styles.genreCardSub}>{cat.subtitle}</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </ScrollView>
            ) : (
              /* Search Results (Artist Circles + Albums + Songs) */
              <>
                {isLoading && <TrackListSkeleton />}

                {!isLoading && results.length > 0 && (
                  <FlatList
                    data={results}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    initialNumToRender={8}
                    maxToRenderPerBatch={8}
                    windowSize={5}
                    removeClippedSubviews={true}
                    ListHeaderComponent={
                      <View>
                        {/* Top: Spotify-style Circular Artist Profiles */}
                        {artists.length > 0 && (
                          <View style={styles.artistsSection}>
                            <View style={styles.sectionHeaderRow}>
                              <Users size={18} color={PALETTE.softHighlight} />
                              <Text style={styles.sectionHeaderTitle}>Profil Artis / Band</Text>
                            </View>
                            <ScrollView
                              horizontal
                              showsHorizontalScrollIndicator={false}
                              contentContainerStyle={styles.artistsScroll}
                            >
                              {artists.map((art) => (
                                <TouchableOpacity
                                  key={art.id}
                                  activeOpacity={0.8}
                                  onPress={() => handleSelectArtist(art)}
                                  style={styles.artistCircleCard}
                                >
                                  <View style={styles.artistCircleWrap}>
                                    <Image source={{ uri: art.artwork }} style={styles.artistCircleImage} />
                                  </View>
                                  <Text numberOfLines={1} style={styles.artistCircleName}>
                                    {art.name}
                                  </Text>
                                  <View style={styles.artistTagRow}>
                                    <CheckCircle2 size={12} color="#38BDF8" fill="#38BDF8" />
                                    <Text style={styles.artistTagText}>Artis</Text>
                                  </View>
                                </TouchableOpacity>
                              ))}
                            </ScrollView>
                          </View>
                        )}

                        {/* Middle: Albums Carousel */}
                        {albums.length > 0 && (
                          <View style={styles.albumsSection}>
                            <View style={styles.albumsHeaderRow}>
                              <Disc size={18} color={PALETTE.softHighlight} />
                              <Text style={styles.albumsHeaderTitle}>Album & Diskografi</Text>
                            </View>
                            <ScrollView
                              horizontal
                              showsHorizontalScrollIndicator={false}
                              contentContainerStyle={styles.albumsScroll}
                            >
                              {albums.map((album) => (
                                <TouchableOpacity
                                  key={album.id}
                                  activeOpacity={0.8}
                                  onPress={() => handleSelectAlbum(album)}
                                  style={styles.albumCard}
                                >
                                  <Image source={{ uri: album.artwork }} style={styles.albumCardImage} />
                                  <Text numberOfLines={1} style={styles.albumCardTitle}>
                                    {album.title}
                                  </Text>
                                  <Text numberOfLines={1} style={styles.albumCardSubtitle}>
                                    {album.year} • {album.artist}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </ScrollView>
                          </View>
                        )}

                        {/* Songs Header */}
                        <View style={styles.songsHeaderRow}>
                          <Music size={16} color={PALETTE.textMuted} />
                          <Text style={styles.songsHeaderTitle}>Semua Lagu</Text>
                        </View>
                      </View>
                    }
                    renderItem={({ item }) => {
                      const isActive = currentTrack?.id === item.id;
                      return (
                        <TrackListItem
                          track={item}
                          isActive={isActive}
                          isPlaying={isActive && isPlaying}
                          onPress={() => playTrack(item, results, 'catalog')}
                          onMorePress={(t) => setSelectedMenuTrack(t)}
                        />
                      );
                    }}
                  />
                )}

                {!isLoading && results.length === 0 && (
                  <View style={styles.emptyContainer}>
                    <Disc3 size={48} color={PALETTE.softHighlight} style={{ opacity: 0.6 }} />
                    <Text style={styles.emptyTitle}>Tidak ada hasil ditemukan</Text>
                    <Text style={styles.emptyDesc}>
                      Coba gunakan nama band, penyanyi, atau judul lagu lainnya.
                    </Text>
                  </View>
                )}
              </>
            )}
          </>
        )}

        {/* Loading Overlay */}
        {(isLoadingAlbum || isLoadingArtist) && (
          <View style={styles.loadingAlbumOverlay}>
            <ActivityIndicator size="large" color={PALETTE.primary} />
            <Text style={styles.loadingAlbumText}>
              {isLoadingArtist ? 'Membuka Profil Artis...' : 'Memuat trek album...'}
            </Text>
          </View>
        )}
      </View>

      {/* 3-Dots Action Sheet Modal */}
      <TrackMenuModal
        track={selectedMenuTrack}
        visible={Boolean(selectedMenuTrack)}
        onClose={() => {
          setSelectedMenuTrack(null);
          refreshProfileSongs();
        }}
      />
    </GradientBackground>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 54,
    paddingHorizontal: 16,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: PALETTE.textPrimary,
    letterSpacing: -0.5,
  },
  screenSubtitle: {
    fontSize: 13,
    color: PALETTE.textMuted,
    marginTop: 4,
    marginBottom: 16,
  },
  searchBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(20, 17, 31, 0.95)',
    borderRadius: 14,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: PALETTE.surfaceBorderStrong,
    marginBottom: 16,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    height: 48,
    color: PALETTE.textPrimary,
    fontSize: 14,
  },
  clearBtn: {
    padding: 6,
  },
  initialScroll: {
    paddingBottom: 130,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: PALETTE.textPrimary,
    marginLeft: 8,
  },
  initialTracksSection: {
    marginBottom: 24,
  },
  // Kotak-Kotak Pilihan Genre & Mood (Browse Cards)
  genresSection: {
    marginBottom: 20,
  },
  genresGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  genreCard: {
    width: GENRE_CARD_WIDTH,
    height: 90,
    borderRadius: 16,
    padding: 12,
    justifyContent: 'space-between',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 3,
  },
  genreCardContent: {
    flex: 1,
    justifyContent: 'space-between',
  },
  genreCardTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  genreCardSub: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.75)',
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 130,
  },
  // Circular Artist Card (Spotify-Style in Search Results)
  artistsSection: {
    marginBottom: 20,
  },
  artistsScroll: {
    paddingRight: 16,
  },
  artistCircleCard: {
    alignItems: 'center',
    width: 105,
    marginRight: 16,
  },
  artistCircleWrap: {
    width: 86,
    height: 86,
    borderRadius: 43,
    overflow: 'hidden',
    backgroundColor: 'rgba(124, 58, 237, 0.3)',
    borderWidth: 2,
    borderColor: PALETTE.primary,
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  artistCircleImage: {
    width: '100%',
    height: '100%',
  },
  artistCircleName: {
    fontSize: 12,
    fontWeight: '700',
    color: PALETTE.textPrimary,
    textAlign: 'center',
    marginTop: 8,
    width: '100%',
  },
  artistTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  artistTagText: {
    fontSize: 11,
    color: '#38BDF8',
    fontWeight: '600',
    marginLeft: 3,
  },
  // Artist Profile Hero View (TIMPA FULL)
  artistHeroBanner: {
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: 'rgba(20, 16, 34, 0.8)',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(167, 139, 250, 0.25)',
  },
  artistHeroBannerImage: {
    width: '100%',
    height: 200,
  },
  artistHeroOverlay: {
    padding: 16,
    backgroundColor: 'rgba(15, 12, 26, 0.95)',
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#38BDF8',
    marginLeft: 5,
  },
  artistHeroTitle: {
    fontSize: 26,
    fontWeight: '900',
    color: PALETTE.textPrimary,
    letterSpacing: -0.5,
  },
  artistHeroSub: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 4,
  },
  artistPlayBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: PALETTE.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 14,
    shadowColor: PALETTE.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  artistPlayBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
    marginLeft: 8,
  },
  artistTrackRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trackIndexNumber: {
    width: 24,
    fontSize: 14,
    fontWeight: '700',
    color: PALETTE.textMuted,
    textAlign: 'center',
    marginRight: 4,
  },
  albumsSection: {
    marginBottom: 16,
  },
  albumsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  albumsHeaderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: PALETTE.textPrimary,
    marginLeft: 8,
  },
  albumsScroll: {
    paddingRight: 16,
  },
  albumCard: {
    width: 120,
    marginRight: 12,
  },
  albumCardImage: {
    width: 120,
    height: 120,
    borderRadius: 12,
    backgroundColor: 'rgba(124, 58, 237, 0.2)',
    marginBottom: 6,
  },
  albumCardTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: PALETTE.textPrimary,
  },
  albumCardSubtitle: {
    fontSize: 11,
    color: PALETTE.textMuted,
    marginTop: 2,
  },
  songsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 8,
  },
  songsHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: PALETTE.textMuted,
    marginLeft: 6,
  },
  albumDetailContainer: {
    flex: 1,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  backBtnText: {
    fontSize: 14,
    color: PALETTE.softHighlight,
    fontWeight: '600',
    marginLeft: 4,
  },
  albumDetailHeader: {
    flexDirection: 'row',
    backgroundColor: 'rgba(20, 17, 31, 0.7)',
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: PALETTE.surfaceBorder,
    alignItems: 'center',
  },
  albumDetailImage: {
    width: 90,
    height: 90,
    borderRadius: 12,
  },
  albumDetailInfo: {
    flex: 1,
    marginLeft: 14,
  },
  albumDetailTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: PALETTE.textPrimary,
  },
  albumDetailArtist: {
    fontSize: 13,
    color: PALETTE.softHighlight,
    marginTop: 4,
    fontWeight: '600',
  },
  albumDetailCount: {
    fontSize: 12,
    color: PALETTE.textMuted,
    marginTop: 4,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: PALETTE.textPrimary,
    marginTop: 14,
  },
  emptyDesc: {
    fontSize: 13,
    color: PALETTE.textMuted,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  loadingAlbumOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingAlbumText: {
    fontSize: 14,
    color: PALETTE.textPrimary,
    fontWeight: '600',
    marginTop: 12,
  },
});
