package com.airbeats.repository;

import com.airbeats.entity.Playlist;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PlaylistRepository extends JpaRepository<Playlist, Long> {

    Optional<Playlist> findByPublicId(String publicId);

    List<Playlist> findByOwnerIdOrderByUpdatedAtDesc(Long ownerId);

    List<Playlist> findByPublicVisibleTrueOrderByUpdatedAtDesc();

    boolean existsByOwnerIdAndNameIgnoreCase(Long ownerId, String name);

    boolean existsByOwnerIdAndNameIgnoreCaseAndPublicIdNot(Long ownerId, String name, String publicId);
}
