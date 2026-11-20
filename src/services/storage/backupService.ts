import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { DatabaseService } from './database';
import { Playlist, Track } from '../../types/music';

export interface VemodraBackupData {
  version: 1;
  app: 'Vemodra';
  exportedAt: number;
  playlists: Array<{
    name: string;
    description?: string;
    tracks: Track[];
  }>;
  likedSongs: Track[];
}

export const BackupService = {
  /**
   * Export all playlists and liked songs to a local .json file and trigger Android share/save dialog
   */
  async exportData(): Promise<string> {
    const playlists = await DatabaseService.getPlaylists();
    const likedSongs = await DatabaseService.getLikedSongs();

    const playlistsWithTracks = await Promise.all(
      playlists.map(async (pl) => {
        const tracks = await DatabaseService.getPlaylistTracks(pl.id);
        return {
          name: pl.name,
          description: pl.description,
          tracks,
        };
      })
    );

    const backupPayload: VemodraBackupData = {
      version: 1,
      app: 'Vemodra',
      exportedAt: Date.now(),
      playlists: playlistsWithTracks,
      likedSongs,
    };

    const fileName = `vemodra_backup_${Date.now()}.json`;
    const filePath = `${FileSystem.documentDirectory}${fileName}`;

    await FileSystem.writeAsStringAsync(filePath, JSON.stringify(backupPayload, null, 2), {
      encoding: FileSystem.EncodingType.UTF8,
    });

    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(filePath, {
        mimeType: 'application/json',
        dialogTitle: 'Export Playlist & Koleksi Vemodra',
        UTI: 'public.json',
      });
    }

    return filePath;
  },

  /**
   * Import playlist data from a JSON string or file content
   */
  async importData(jsonContent: string): Promise<{ playlistsImported: number; likedImported: number }> {
    try {
      const data: VemodraBackupData = JSON.parse(jsonContent);

      if (data.app !== 'Vemodra' || !data.version) {
        throw new Error('Format file backup tidak valid untuk Vemodra.');
      }

      let plCount = 0;
      let likedCount = 0;

      // Import Liked Songs
      if (Array.isArray(data.likedSongs)) {
        for (const track of data.likedSongs) {
          await DatabaseService.addLikedSong(track);
          likedCount++;
        }
      }

      // Import Playlists
      if (Array.isArray(data.playlists)) {
        for (const item of data.playlists) {
          const newPl = await DatabaseService.createPlaylist(item.name, item.description);
          if (Array.isArray(item.tracks)) {
            for (const tr of item.tracks) {
              await DatabaseService.addTrackToPlaylist(newPl.id, tr);
            }
          }
          plCount++;
        }
      }

      return { playlistsImported: plCount, likedImported: likedCount };
    } catch (err: any) {
      throw new Error(`Gagal memuat file cadangan: ${err.message}`);
    }
  },
};
