package com.airbeats.repository;

import com.airbeats.entity.ExternalSource;
import com.airbeats.entity.Track;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface TrackRepository extends JpaRepository<Track, Long> {

    Optional<Track> findByExternalSourceAndExternalTrackId(ExternalSource externalSource, String externalTrackId);

    @Query("""
            SELECT t FROM Track t
            WHERE LOWER(t.title) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(t.artistName) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(COALESCE(t.albumName, '')) LIKE LOWER(CONCAT('%', :query, '%'))
               OR LOWER(COALESCE(t.genre, '')) LIKE LOWER(CONCAT('%', :query, '%'))
            ORDER BY t.popularityScore DESC, t.id DESC
            """)
    List<Track> searchLocalCatalog(@Param("query") String query, Pageable pageable);

    List<Track> findAllByOrderByPopularityScoreDesc(Pageable pageable);
}
