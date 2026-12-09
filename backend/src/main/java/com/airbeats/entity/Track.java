package com.airbeats.entity;

import jakarta.persistence.*;
import org.hibernate.type.NumericBooleanConverter;

import java.time.OffsetDateTime;

@Entity
@Table(name = "TRACKS")
public class Track {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "EXTERNAL_SOURCE", nullable = false, length = 30)
    private ExternalSource externalSource = ExternalSource.SPOTIFY;

    @Column(name = "EXTERNAL_TRACK_ID", nullable = false, length = 128)
    private String externalTrackId;

    @Column(name = "TITLE", nullable = false, length = 255)
    private String title;

    @Column(name = "ARTIST_NAME", nullable = false, length = 255)
    private String artistName;

    @Column(name = "ALBUM_NAME", length = 255)
    private String albumName;

    @Column(name = "ALBUM_ART_URL", length = 512)
    private String albumArtUrl;

    @Column(name = "PREVIEW_URL", length = 512)
    private String previewUrl;

    @Column(name = "STREAM_URL", length = 512)
    private String streamUrl;

    @Column(name = "DURATION_MS", nullable = false)
    private Integer durationMs;

    @Column(name = "ISRC", length = 32)
    private String isrc;

    @Column(name = "GENRE", length = 100)
    private String genre;

    @Convert(converter = NumericBooleanConverter.class)
    @Column(name = "EXPLICIT_CONTENT", nullable = false)
    private boolean explicitContent = false;

    @Convert(converter = NumericBooleanConverter.class)
    @Column(name = "IS_PREMIUM_ONLY", nullable = false)
    private boolean premiumOnly = false;

    @Column(name = "POPULARITY_SCORE", nullable = false)
    private int popularityScore = 0;

    @Column(name = "CREATED_AT", nullable = false, updatable = false)
    private OffsetDateTime createdAt;

    @Column(name = "UPDATED_AT", nullable = false)
    private OffsetDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        OffsetDateTime now = OffsetDateTime.now();
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = OffsetDateTime.now();
    }

    public Long getId() { return id; }
    public ExternalSource getExternalSource() { return externalSource; }
    public void setExternalSource(ExternalSource externalSource) { this.externalSource = externalSource; }
    public String getExternalTrackId() { return externalTrackId; }
    public void setExternalTrackId(String externalTrackId) { this.externalTrackId = externalTrackId; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public String getArtistName() { return artistName; }
    public void setArtistName(String artistName) { this.artistName = artistName; }
    public String getAlbumName() { return albumName; }
    public void setAlbumName(String albumName) { this.albumName = albumName; }
    public String getAlbumArtUrl() { return albumArtUrl; }
    public void setAlbumArtUrl(String albumArtUrl) { this.albumArtUrl = albumArtUrl; }
    public String getPreviewUrl() { return previewUrl; }
    public void setPreviewUrl(String previewUrl) { this.previewUrl = previewUrl; }
    public String getStreamUrl() { return streamUrl; }
    public void setStreamUrl(String streamUrl) { this.streamUrl = streamUrl; }
    public Integer getDurationMs() { return durationMs; }
    public void setDurationMs(Integer durationMs) { this.durationMs = durationMs; }
    public String getIsrc() { return isrc; }
    public void setIsrc(String isrc) { this.isrc = isrc; }
    public String getGenre() { return genre; }
    public void setGenre(String genre) { this.genre = genre; }
    public boolean isExplicitContent() { return explicitContent; }
    public void setExplicitContent(boolean explicitContent) { this.explicitContent = explicitContent; }
    public boolean isPremiumOnly() { return premiumOnly; }
    public void setPremiumOnly(boolean premiumOnly) { this.premiumOnly = premiumOnly; }
    public int getPopularityScore() { return popularityScore; }
    public void setPopularityScore(int popularityScore) { this.popularityScore = popularityScore; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
