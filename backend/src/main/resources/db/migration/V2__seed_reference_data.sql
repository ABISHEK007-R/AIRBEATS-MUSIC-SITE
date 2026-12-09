-- ============================================================================
-- AirBeats Music Streaming Platform - Reference Seed Data (V2)
-- Idempotent Oracle MERGE statements for RBAC Roles and Subscription Plans
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Seed RBAC Roles
-- ----------------------------------------------------------------------------
MERGE INTO ROLES target
USING (
    SELECT 'ROLE_USER'         AS NAME, 'Standard free-tier listener with basic playback and playlist access' AS DESCRIPTION FROM DUAL UNION ALL
    SELECT 'ROLE_PREMIUM_USER' AS NAME, 'Paid subscriber with ad-free 320kbps streaming, exclusive tracks, and offline mode' AS DESCRIPTION FROM DUAL UNION ALL
    SELECT 'ROLE_ADMIN'        AS NAME, 'Platform administrator with catalog, user, and billing oversight' AS DESCRIPTION FROM DUAL
) src
ON (target.NAME = src.NAME)
WHEN MATCHED THEN
    UPDATE SET target.DESCRIPTION = src.DESCRIPTION
WHEN NOT MATCHED THEN
    INSERT (NAME, DESCRIPTION)
    VALUES (src.NAME, src.DESCRIPTION);

-- ----------------------------------------------------------------------------
-- 2. Seed Subscription Plans
-- Note: Replace STRIPE_PRICE_ID placeholders with your Stripe Sandbox Price IDs
-- ----------------------------------------------------------------------------
MERGE INTO SUBSCRIPTION_PLANS target
USING (
    SELECT
        'FREE' AS PLAN_CODE,
        'AirBeats Free' AS NAME,
        'Ad-supported streaming at standard 128 kbps audio quality.' AS DESCRIPTION,
        0 AS PRICE_CENTS,
        'USD' AS CURRENCY,
        'NONE' AS BILLING_INTERVAL,
        NULL AS STRIPE_PRICE_ID,
        128 AS MAX_AUDIO_KBPS,
        0 AS IS_AD_FREE,
        0 AS ALLOWS_OFFLINE,
        1 AS IS_ACTIVE
    FROM DUAL
    UNION ALL
    SELECT
        'PREMIUM_MONTHLY' AS PLAN_CODE,
        'AirBeats Premium Monthly' AS NAME,
        'Ad-free high-fidelity 320 kbps streaming, unlimited skips, and exclusive releases.' AS DESCRIPTION,
        999 AS PRICE_CENTS,
        'USD' AS CURRENCY,
        'MONTHLY' AS BILLING_INTERVAL,
        'price_sandbox_premium_monthly' AS STRIPE_PRICE_ID,
        320 AS MAX_AUDIO_KBPS,
        1 AS IS_AD_FREE,
        1 AS ALLOWS_OFFLINE,
        1 AS IS_ACTIVE
    FROM DUAL
    UNION ALL
    SELECT
        'PREMIUM_ANNUAL' AS PLAN_CODE,
        'AirBeats Premium Annual' AS NAME,
        'Full Premium benefits for 12 months at two months free.' AS DESCRIPTION,
        9990 AS PRICE_CENTS,
        'USD' AS CURRENCY,
        'ANNUAL' AS BILLING_INTERVAL,
        'price_sandbox_premium_annual' AS STRIPE_PRICE_ID,
        320 AS MAX_AUDIO_KBPS,
        1 AS IS_AD_FREE,
        1 AS ALLOWS_OFFLINE,
        1 AS IS_ACTIVE
    FROM DUAL
) src
ON (target.PLAN_CODE = src.PLAN_CODE)
WHEN MATCHED THEN
    UPDATE SET
        target.NAME             = src.NAME,
        target.DESCRIPTION      = src.DESCRIPTION,
        target.PRICE_CENTS      = src.PRICE_CENTS,
        target.CURRENCY         = src.CURRENCY,
        target.BILLING_INTERVAL = src.BILLING_INTERVAL,
        target.MAX_AUDIO_KBPS   = src.MAX_AUDIO_KBPS,
        target.IS_AD_FREE       = src.IS_AD_FREE,
        target.ALLOWS_OFFLINE   = src.ALLOWS_OFFLINE,
        target.IS_ACTIVE        = src.IS_ACTIVE
WHEN NOT MATCHED THEN
    INSERT (
        PLAN_CODE, NAME, DESCRIPTION, PRICE_CENTS, CURRENCY,
        BILLING_INTERVAL, STRIPE_PRICE_ID, MAX_AUDIO_KBPS,
        IS_AD_FREE, ALLOWS_OFFLINE, IS_ACTIVE
    )
    VALUES (
        src.PLAN_CODE, src.NAME, src.DESCRIPTION, src.PRICE_CENTS, src.CURRENCY,
        src.BILLING_INTERVAL, src.STRIPE_PRICE_ID, src.MAX_AUDIO_KBPS,
        src.IS_AD_FREE, src.ALLOWS_OFFLINE, src.IS_ACTIVE
    );

COMMIT;
