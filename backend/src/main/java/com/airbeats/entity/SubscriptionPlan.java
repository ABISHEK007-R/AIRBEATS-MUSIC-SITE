package com.airbeats.entity;

import jakarta.persistence.*;
import org.hibernate.type.NumericBooleanConverter;

import java.time.OffsetDateTime;

@Entity
@Table(name = "SUBSCRIPTION_PLANS")
public class SubscriptionPlan {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "PLAN_CODE", nullable = false, unique = true, length = 50)
    private String planCode;

    @Column(name = "NAME", nullable = false, length = 100)
    private String name;

    @Column(name = "DESCRIPTION", length = 500)
    private String description;

    @Column(name = "PRICE_CENTS", nullable = false)
    private long priceCents;

    @Column(name = "CURRENCY", nullable = false, length = 3)
    private String currency = "USD";

    @Column(name = "BILLING_INTERVAL", nullable = false, length = 20)
    private String billingInterval;

    @Column(name = "STRIPE_PRICE_ID", unique = true, length = 100)
    private String stripePriceId;

    @Column(name = "MAX_AUDIO_KBPS", nullable = false)
    private int maxAudioKbps = 128;

    @Convert(converter = NumericBooleanConverter.class)
    @Column(name = "IS_AD_FREE", nullable = false)
    private boolean adFree = false;

    @Convert(converter = NumericBooleanConverter.class)
    @Column(name = "ALLOWS_OFFLINE", nullable = false)
    private boolean allowsOffline = false;

    @Convert(converter = NumericBooleanConverter.class)
    @Column(name = "IS_ACTIVE", nullable = false)
    private boolean active = true;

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
    public String getPlanCode() { return planCode; }
    public void setPlanCode(String planCode) { this.planCode = planCode; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public long getPriceCents() { return priceCents; }
    public void setPriceCents(long priceCents) { this.priceCents = priceCents; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getBillingInterval() { return billingInterval; }
    public void setBillingInterval(String billingInterval) { this.billingInterval = billingInterval; }
    public String getStripePriceId() { return stripePriceId; }
    public void setStripePriceId(String stripePriceId) { this.stripePriceId = stripePriceId; }
    public int getMaxAudioKbps() { return maxAudioKbps; }
    public void setMaxAudioKbps(int maxAudioKbps) { this.maxAudioKbps = maxAudioKbps; }
    public boolean isAdFree() { return adFree; }
    public void setAdFree(boolean adFree) { this.adFree = adFree; }
    public boolean isAllowsOffline() { return allowsOffline; }
    public void setAllowsOffline(boolean allowsOffline) { this.allowsOffline = allowsOffline; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}
