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
    public static TrackResponse from(Track track, boolean userIsPremium) {
        boolean canStream = !track.isPremiumOnly() || userIsPremium;
        String resolvedUrl = canStream
                ? (track.getStreamUrl() != null ? track.getStreamUrl() : track.getPreviewUrl())
                : null;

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
                track.isPremiumOnly(),
                canStream,
                userIsPremium ? 320 : 128,
                userIsPremium,
                track.getPopularityScore()
        );
    }
}
