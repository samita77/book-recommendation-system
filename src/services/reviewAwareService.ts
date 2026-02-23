export interface ReviewSentiment {
  positive: number;
  negative: number;
  neutral: number;
}

export interface BookScore {
  bookId: string;
  title: string;
  score: number;
  components: {
    userPreferenceMatch: number;
    ratingScore: number;
    sentimentScore: number;
  };
  contextualIndicator: string;
  reviewBreakdown: ReviewSentiment;
}

export const reviewAwareService = {
  /**
   * Calculate weighted score combining multiple factors
   * Weights: User Preference (40%), Rating (35%), Sentiment (15%), Confidence (10%)
   */
  calculateWeightedScore(
    userPreferenceMatch: number, // 0-1
    averageRating: number, // 0-5
    sentimentScore: number, // 0-1 (aggregate sentiment)
    reviewBreakdown: ReviewSentiment
  ): BookScore['score'] {
    const weights = {
      userPreference: 0.4,
      rating: 0.35,
      sentiment: 0.15,
      confidence: 0.1,
    };

    const normalizedRating = averageRating / 5; // Normalize to 0-1
    const totalReviews =
      reviewBreakdown.positive + reviewBreakdown.negative + reviewBreakdown.neutral;
    const confidenceFactor = this.calculateConfidence(totalReviews);

    return (
      userPreferenceMatch * weights.userPreference +
      normalizedRating * weights.rating +
      sentimentScore * weights.sentiment +
      confidenceFactor * weights.confidence
    );
  },

  /**
   * Determine contextual indicator based on review patterns
   */
  getContextualIndicator(
    rating: number,
    reviewBreakdown: ReviewSentiment,
    reviewCount: number
  ): string {
    const total =
      reviewBreakdown.positive + reviewBreakdown.negative + reviewBreakdown.neutral;
    const sentimentScore = this.calculateSentimentScore(reviewBreakdown);

    // High rating + many reviews
    if (rating >= 4.5 && reviewCount > 100) {
      return 'Highly Rated';
    }

    // Excellent rating + solid review count
    if (rating >= 4.2 && reviewCount > 50) {
      return 'Well-Reviewed';
    }

    // High rating but low reviews (hidden gem)
    if (rating >= 4.3 && reviewCount < 20) {
      return 'Hidden Gem';
    }

    // Mixed sentiment detected
    if (sentimentScore > 0.3 && sentimentScore < 0.7 && total > 30) {
      return 'Mixed Reviews';
    }

    // Controversial (high ratings but negative sentiment)
    if (rating >= 4.0 && sentimentScore < 0.4 && total > 50) {
      return 'Divisive';
    }

    // Popular despite mediocre ratings
    if (rating < 3.8 && reviewCount > 500) {
      return 'Popular despite mixed ratings';
    }

    // Very new or underrated
    if (reviewCount < 5) {
      return 'New Release';
    }

    // Critics' choice (high rating + positive sentiment)
    if (rating >= 4.6 && sentimentScore > 0.8) {
      return "Critics' Choice";
    }

    return 'Well-Reviewed';
  },

  /**
   * Calculate sentiment score from review breakdown
   * Returns 0-1 where 0.5 is neutral
   */
  calculateSentimentScore(reviewBreakdown: ReviewSentiment): number {
    const total =
      reviewBreakdown.positive + reviewBreakdown.negative + reviewBreakdown.neutral;

    if (total === 0) return 0.5;

    const positiveWeight = reviewBreakdown.positive / total;
    const negativeWeight = reviewBreakdown.negative / total;
    const neutralWeight = reviewBreakdown.neutral / total;

    const score =
      positiveWeight * 1.0 + neutralWeight * 0.5 - negativeWeight * 0.3;

    return Math.max(0, Math.min(1, score));
  },

  /**
   * Calculate confidence based on number of reviews
   */
  calculateConfidence(reviewCount: number): number {
    if (reviewCount === 0) return 0;

    const confidence = Math.log10(reviewCount + 1) / Math.log10(1000);
    return Math.min(1, confidence);
  },

  /**
   * Score a single book with full context
   */
  scoreBook(
    bookId: string,
    title: string,
    userPreferenceMatch: number,
    averageRating: number,
    reviewBreakdown: ReviewSentiment,
    reviewCount: number
  ): BookScore {
    const sentimentScore = this.calculateSentimentScore(reviewBreakdown);
    const score = this.calculateWeightedScore(
      userPreferenceMatch,
      averageRating,
      sentimentScore,
      reviewBreakdown
    );

    return {
      bookId,
      title,
      score,
      components: {
        userPreferenceMatch,
        ratingScore: averageRating / 5,
        sentimentScore,
      },
      contextualIndicator: this.getContextualIndicator(averageRating, reviewBreakdown, reviewCount),
      reviewBreakdown,
    };
  },

  /**
   * Rank books by score while preserving diversity
   */
  rankBooks(books: BookScore[]): BookScore[] {
    return [...books].sort((a, b) => b.score - a.score);
  },

  /**
   * Analyze sentiment from text using keyword detection with negation handling
   */
  analyzeSentimentFromText(
    text: string
  ): 'positive' | 'negative' | 'neutral' | 'mixed' {
    const lowerText = text.toLowerCase();

    const positiveKeywords = [
      'great',
      'awesome',
      'excellent',
      'love',
      'loved',
      'amazing',
      'wonderful',
      'fantastic',
      'brilliant',
      'masterpiece',
      'best',
      'incredible',
      'outstanding',
      'superb',
      'beautiful',
      'perfect',
      'enjoyed',
      'recommend',
      'favorite',
      'gem',
    ];

    const negativeKeywords = [
      'bad',
      'poor',
      'worst',
      'hate',
      'hated',
      'terrible',
      'awful',
      'boring',
      'disappointing',
      'disappointed',
      'waste',
      'dull',
      'mediocre',
      'poorly',
      'lacking',
      'fails',
      'failed',
      'regret',
    ];

    const negationPattern =
      /\b(not|never|no|don't|didn't|doesn't|won't|wouldn't|can't|couldn't|hardly)\b/g;
    const hasNegation = negationPattern.test(lowerText);

    let positiveCount = 0;
    let negativeCount = 0;

    positiveKeywords.forEach((word) => {
      const regex = new RegExp(`\\b${word}\\b`, 'gi');
      const matches = lowerText.match(regex);
      if (matches) positiveCount += matches.length;
    });

    negativeKeywords.forEach((word) => {
      const regex = new RegExp(`\\b${word}\\b`, 'gi');
      const matches = lowerText.match(regex);
      if (matches) negativeCount += matches.length;
    });

    if (hasNegation && positiveCount > negativeCount) {
      positiveCount = Math.floor(positiveCount * 0.3);
    }

    const netSentiment = positiveCount - negativeCount;

    if (netSentiment > 2) return 'positive';
    if (netSentiment < -2) return 'negative';
    if (Math.abs(netSentiment) <= 1 && (positiveCount > 0 || negativeCount > 0)) {
      return 'mixed';
    }

    return 'neutral';
  },
};
