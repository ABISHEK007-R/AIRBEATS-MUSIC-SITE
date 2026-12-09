-- ============================================================================
-- AirBeats Oracle Database Schema Migration (V7)
-- Adds AUDIUS to TRACKS.EXTERNAL_SOURCE for full-length open track streaming.
-- ============================================================================

ALTER TABLE TRACKS DROP CONSTRAINT CK_TRACKS_SOURCE;

ALTER TABLE TRACKS ADD CONSTRAINT CK_TRACKS_SOURCE
    CHECK (EXTERNAL_SOURCE IN ('SPOTIFY', 'ITUNES', 'DEEZER', 'AUDIUS', 'INTERNAL'));
