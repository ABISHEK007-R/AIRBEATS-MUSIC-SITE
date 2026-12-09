package com.airbeats.dto.response;

import com.airbeats.entity.Track;

public record TrackResponse(
        Long id,
        String externalSource,
        String externalTrackId,
        String title,
        String artistName,
        String albumName,
        String albumArtUrl,
        String playbackUrl,
        Integer durationMs,
        String genre,
        boolean explicitContent,
        boolean premiumOnly,
        boolean streamable,
        int audioQualityKbps,
        boolean adFree,
        int popularityScore
) {
    public static TrackResponse from(Track track, boolean unlocked) {
        String resolvedUrl = track.getStreamUrl() != null ? track.getStreamUrl() : track.getPreviewUrl();
        boolean canStream = resolvedUrl != null;

        return new TrackResponse(
                track.getId(),
                track.getExternalSource().name(),
                track.getExternalTrackId(),
                track.getTitle(),
                track.getArtistName(),
                track.getAlbumName(),
                track.getAlbumArtUrl(),
                resolvedUrl,
                track.getDurationMs(),
                track.getGenre(),
                track.isExplicitContent(),
                false,
                canStream,
                320,
                true,
                track.getPopularityScore()
        );
    }
}
