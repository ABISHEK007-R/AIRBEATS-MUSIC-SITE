package com.airbeats.dto.response;

import com.airbeats.entity.Playlist;

import java.time.OffsetDateTime;
import java.util.List;

public record PlaylistResponse(
        String publicId,
        String name,
        String description,
        String coverImageUrl,
        boolean publicVisible,
        String ownerPublicId,
        String ownerDisplayName,
        int trackCount,
        List<PlaylistTrackItem> tracks,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public record PlaylistTrackItem(
            int position,
            OffsetDateTime addedAt,
            TrackResponse track
    ) {}

    public static PlaylistResponse from(Playlist playlist, boolean userIsPremium) {
        List<PlaylistTrackItem> items = playlist.getPlaylistTracks().stream()
                .map(pt -> new PlaylistTrackItem(
                        pt.getPosition(),
                        pt.getAddedAt(),
                        TrackResponse.from(pt.getTrack(), userIsPremium)
                ))
                .toList();

        return new PlaylistResponse(
                playlist.getPublicId(),
                playlist.getName(),
                playlist.getDescription(),
                playlist.getCoverImageUrl(),
                playlist.isPublicVisible(),
                playlist.getOwner().getPublicId(),
                playlist.getOwner().getDisplayName(),
                items.size(),
                items,
                playlist.getCreatedAt(),
                playlist.getUpdatedAt()
        );
    }
}
