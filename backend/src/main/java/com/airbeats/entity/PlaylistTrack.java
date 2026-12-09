package com.airbeats.entity;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

@Entity
@Table(name = "PLAYLIST_TRACKS")
public class PlaylistTrack {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "PLAYLIST_ID", nullable = false)
    private Playlist playlist;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "TRACK_ID", nullable = false)
    private Track track;

    @Column(name = "POSITION", nullable = false)
    private Integer position;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ADDED_BY", nullable = false)
    private User addedBy;

    @Column(name = "ADDED_AT", nullable = false, updatable = false)
    private OffsetDateTime addedAt;

    @PrePersist
    protected void onCreate() {
        if (this.addedAt == null) {
            this.addedAt = OffsetDateTime.now();
        }
    }

    public Long getId() { return id; }
    public Playlist getPlaylist() { return playlist; }
    public void setPlaylist(Playlist playlist) { this.playlist = playlist; }
    public Track getTrack() { return track; }
    public void setTrack(Track track) { this.track = track; }
    public Integer getPosition() { return position; }
    public void setPosition(Integer position) { this.position = position; }
    public User getAddedBy() { return addedBy; }
    public void setAddedBy(User addedBy) { this.addedBy = addedBy; }
    public OffsetDateTime getAddedAt() { return addedAt; }
}
