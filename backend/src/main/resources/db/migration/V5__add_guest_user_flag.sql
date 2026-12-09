-- ============================================================================
-- AirBeats Oracle Database Schema Migration (V5)
-- Adds IS_GUEST flag to USERS to support instant guest sessions and seamless
-- in-place upgrades to permanent member accounts.
-- ============================================================================

ALTER TABLE USERS ADD (
    IS_GUEST NUMBER(1) DEFAULT 0 NOT NULL
);

ALTER TABLE USERS ADD CONSTRAINT CK_USERS_GUEST CHECK (IS_GUEST IN (0, 1));
CREATE INDEX IDX_USERS_IS_GUEST ON USERS (IS_GUEST);
