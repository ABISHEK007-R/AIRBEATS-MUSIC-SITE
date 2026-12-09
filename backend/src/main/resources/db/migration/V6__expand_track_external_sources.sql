-- ============================================================================
-- AirBeats Oracle Database Schema Migration (V6)
-- Expands TRACKS.EXTERNAL_SOURCE to support trusted open music providers
-- (ITUNES, DEEZER) alongside SPOTIFY and INTERNAL.
-- ============================================================================

ALTER TABLE TRACKS DROP CONSTRAINT CK_TRACKS_SOURCE;

ALTER TABLE TRACKS ADD CONSTRAINT CK_TRACKS_SOURCE
    CHECK (EXTERNAL_SOURCE IN ('SPOTIFY', 'ITUNES', 'DEEZER', 'INTERNAL'));
