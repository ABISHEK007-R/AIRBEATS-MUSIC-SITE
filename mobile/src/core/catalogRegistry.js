/**
 * Open-Closed Registries for Music Search Providers, Scoring Rules, and Recommendations.
 * New providers or scoring/recommendation strategies can be registered via extension
 * without modifying the core orchestration pipelines.
 */

export class SearchProviderRegistry {
  constructor() {
    this.providers = new Map();
  }

  register(provider) {
    if (!provider?.id || typeof provider.searchTracks !== 'function') {
      throw new Error('Provider must define id and searchTracks()');
    }
    this.providers.set(provider.id, {
      priority: 50,
      ...provider,
    });
    return this;
  }

  getAll() {
    return Array.from(this.providers.values()).sort((a, b) => b.priority - a.priority);
  }
}

export class ScoringPipeline {
  constructor() {
    this.rules = [];
  }

  registerRule(rule) {
    if (!rule?.id || typeof rule.score !== 'function') {
      throw new Error('Scoring rule must define id and score(track, context)');
    }
    const existingIdx = this.rules.findIndex((r) => r.id === rule.id);
    if (existingIdx >= 0) {
      this.rules[existingIdx] = rule;
    } else {
      this.rules.push(rule);
    }
    return this;
  }

  evaluate(track, context) {
    let total = 0;
    for (const rule of this.rules) {
      total += Number(rule.score(track, context)) || 0;
    }
    return total;
  }
}

export class RecommendationStrategyRegistry {
  constructor() {
    this.strategies = [];
  }

  registerStrategy(strategy) {
    if (!strategy?.id || typeof strategy.findNext !== 'function') {
      throw new Error('Recommendation strategy must define id and findNext(context)');
    }
    this.strategies.push({
      priority: 50,
      ...strategy,
    });
    this.strategies.sort((a, b) => b.priority - a.priority);
    return this;
  }

  async resolveNext(context) {
    for (const strategy of this.strategies) {
      try {
        const candidate = await strategy.findNext(context);
        if (candidate) return candidate;
      } catch {
        // Continue cleanly to next extension strategy
      }
    }
    return null;
  }
}
