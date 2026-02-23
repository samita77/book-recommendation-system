"use client";

import React from "react";

interface ReviewContextualIndicatorProps {
  indicator: string;
  rating: number;
  reviewCount: number;
  className?: string;
}

const getIndicatorStyle = (
  indicator: string
): { bg: string; text: string; icon: string } => {
  const styles: Record<string, { bg: string; text: string; icon: string }> = {
    "Highly rated": {
      bg: "bg-green-100",
      text: "text-green-800",
      icon: "⭐",
    },
    "Mixed reviews": {
      bg: "bg-yellow-100",
      text: "text-yellow-800",
      icon: "⚖️",
    },
    "Popular despite low ratings": {
      bg: "bg-blue-100",
      text: "text-blue-800",
      icon: "🔥",
    },
    "Well-reviewed": {
      bg: "bg-green-50",
      text: "text-green-700",
      icon: "✓",
    },
    "Not enough reviews": {
      bg: "bg-gray-100",
      text: "text-gray-700",
      icon: "❓",
    },
    New: {
      bg: "bg-purple-100",
      text: "text-purple-800",
      icon: "✨",
    },
  };

  return styles[indicator] || styles["Well-reviewed"];
};

export default function ReviewContextualIndicator({
  indicator,
  rating,
  reviewCount,
  className = "",
}: ReviewContextualIndicatorProps) {
  const style = getIndicatorStyle(indicator);

  return (
    <div
      className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium ${style.bg} ${style.text} ${className}`}
      title={`${rating.toFixed(1)}★ (${reviewCount} reviews)`}
    >
      <span>{style.icon}</span>
      <span>{indicator}</span>
    </div>
  );
}
