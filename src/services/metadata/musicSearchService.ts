import Constants from 'expo-constants';
import { Track } from '../../types/music';
import { MMKVService } from '../storage/mmkvStorage';

export interface AlbumItem {
  id: string;
  title: string;
  artist: string;
  year: number | string;
  artwork: string;
}

export interface ArtistItem {
  id: string;
  name: string;
  artwork: string;
  type?: string;
}

export interface SearchResult {
  tracks: Track[];
  albums: AlbumItem[];
  artists: ArtistItem[];
}

export const PRODUCTION_CLOUD_API_URL = 'https://vemodra.web.id';

/**
 * Resolves the backend API URL.
 * Automatically connects to the 24/7 Cloud VPS backend in production.
 */
const getBaseApiUrl = () => {
  try {
    const custom = MMKVService.getString('CUSTOM_SERVER_URL');
    if (custom && custom.trim().length > 0) return custom.trim();
  } catch {}

  // If in local Expo development and not standalone, can use local dev server if configured
  if (__DEV__) {
    const host =
      Constants.expoConfig?.hostUri?.split(':')[0] ||
      Constants.expoGoConfig?.debuggerHost?.split(':')[0] ||
      (Constants as any).manifest2?.extra?.expoGo?.debuggerHost?.split(':')[0];
    if (host && host !== '192.168.8.115') {
      return `http://${host}:8081`;
    }
  }

  return PRODUCTION_CLOUD_API_URL;
};

export const MusicSearchService = {
  /**
   * Search for songs, albums, and artist profiles (Spotify-style).
   */
  async searchWithAlbums(query: string): Promise<SearchResult> {
    if (!query || query.trim().length === 0) {
      return { tracks: [], albums: [], artists: [] };
    }

    const trimmed = query.trim();
    const encoded = encodeURIComponent(trimmed);
    const apiBase = getBaseApiUrl();

    try {
      const response = await fetch(`${apiBase}/api/search?q=${encoded}`, {
        headers: { Accept: 'application/json' },
      });

      if (response.ok) {
        const data = await response.json();
        const rawTracks = Array.isArray(data.tracks) ? data.tracks : (Array.isArray(data) ? data : []);
        const rawAlbums = Array.isArray(data.albums) ? data.albums : [];
        const rawArtists = Array.isArray(data.artists) ? data.artists : [];

        const filteredTracks = rawTracks.filter((t: Track) => (t.duration || 0) >= 60);

        return {
          tracks: filteredTracks,
          albums: rawAlbums,
          artists: rawArtists,
        };
      }
    } catch (err) {
      console.warn('[MusicSearchService] searchWithAlbums warning:', err);
    }

    return { tracks: [], albums: [], artists: [] };
  },

  async search(query: string): Promise<Track[]> {
    const res = await this.searchWithAlbums(query);
    return res.tracks;
  },

  /**
   * Get all tracks inside an album (when user taps an Album card)
   */
  async getAlbumTracks(albumId: string, title?: string, artist?: string): Promise<{ title: string; artist: string; artwork: string; tracks: Track[] } | null> {
    const apiBase = getBaseApiUrl();
    try {
      const url = `${apiBase}/api/album?id=${encodeURIComponent(albumId)}&title=${encodeURIComponent(title || '')}&artist=${encodeURIComponent(artist || '')}`;
      const res = await fetch(url);
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[MusicSearchService] getAlbumTracks error:', e);
    }
    return null;
  },

  /**
   * Get artist details, popular tracks, and albums (Spotify Artist Profile)
   */
  async getArtistDetails(artistId?: string, artistName?: string): Promise<{
    id: string;
    name: string;
    artwork: string;
    tracks: Track[];
    albums: AlbumItem[];
  } | null> {
    const apiBase = getBaseApiUrl();
    try {
      const idParam = artistId ? encodeURIComponent(artistId) : '';
      const nameParam = artistName ? encodeURIComponent(artistName) : '';
      const res = await fetch(`${apiBase}/api/artist?id=${idParam}&name=${nameParam}`);
      if (res.ok) {
        return await res.json();
      }
    } catch (e) {
      console.warn('[MusicSearchService] getArtistDetails error:', e);
    }
    return null;
  },

  /**
   * Get Gen Z trending recommendations with random shuffle algorithm.
   */
  async getTrendingTracks(): Promise<Track[]> {
    const apiBase = getBaseApiUrl();
    try {
      const response = await fetch(`${apiBase}/api/recommendations`, {
        headers: { Accept: 'application/json' },
      });

      if (response.ok) {
        const tracks: Track[] = await response.json();
        if (Array.isArray(tracks) && tracks.length > 0) {
          return tracks.filter((t) => (t.duration || 0) >= 60);
        }
      }
    } catch (err) {
      console.warn('[MusicSearchService] Recommendations error:', err);
    }

    return [];
  },

  /**
   * Fetch song lyrics (via LRCLIB / Metro proxy)
   */
  async getLyrics(
    trackName: string,
    artistName: string,
    duration?: number
  ): Promise<{ lyrics: string; isSynced: boolean }> {
    const apiBase = getBaseApiUrl();
    try {
      const durParam = duration && duration > 0 ? `&duration=${Math.round(duration)}` : '';
      const url = `${apiBase}/api/lyrics?track=${encodeURIComponent(trackName)}&title=${encodeURIComponent(trackName)}&artist=${encodeURIComponent(artistName)}${durParam}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        return {
          lyrics: data.lyrics || '',
          isSynced: Boolean(data.isSynced),
        };
      }
    } catch (err) {
      console.warn('[MusicSearchService] Lyrics error:', err);
    }
    return { lyrics: '', isSynced: false };
  },

  /**
   * Import playlist from Spotify URL or ID
   */
  async importSpotifyPlaylist(spotifyUrl: string): Promise<{
    name: string;
    description: string;
    coverArt: string;
    totalTracks: number;
    tracks: Track[];
  } | null> {
    const apiBase = getBaseApiUrl();
    try {
      const response = await fetch(
        `${apiBase}/api/spotify-playlist?url=${encodeURIComponent(spotifyUrl.trim())}`,
        {
          headers: { Accept: 'application/json' },
        }
      );

      if (response.ok) {
        return await response.json();
      }
    } catch (err) {
      console.warn('[MusicSearchService] importSpotifyPlaylist error:', err);
    }
    return null;
  },

  /**
   * Dynamically resolve genuine HD artwork & album name for a track
   */
  async resolveArtwork(title: string, artist: string): Promise<{ artwork: string; album?: string } | null> {
    const apiBase = getBaseApiUrl();
    try {
      const res = await fetch(
        `${apiBase}/api/artwork?title=${encodeURIComponent(title.trim())}&artist=${encodeURIComponent(artist.trim())}`,
        { headers: { Accept: 'application/json' } }
      );
      if (res.ok) {
        return await res.json();
      }
    } catch (err) {
      console.warn('[MusicSearchService] resolveArtwork error:', err);
    }
    return null;
  },
};
