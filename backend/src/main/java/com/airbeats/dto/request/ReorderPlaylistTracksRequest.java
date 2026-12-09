package com.airbeats.dto.request;

import jakarta.validation.constraints.NotEmpty;
import java.util.List;

public record ReorderPlaylistTracksRequest(
        @NotEmpty(message = "Ordered track IDs are required")
        List<Long> orderedTrackIds
) {}
