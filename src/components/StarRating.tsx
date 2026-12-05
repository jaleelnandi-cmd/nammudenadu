"use client";

export type RateDriverTarget = {
  driver: { id: number; name: string };
};

export type ReviewSavedPayload = {
  rating?: number;
};

export function DriverRatingBadge({
  rating = 0,
  count = 0,
  compact = false,
}: {
  rating?: number;
  count?: number;
  compact?: boolean;
}) {
  if (!count || count <= 0) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
      <span>★</span>
      <span>{Number(rating || 0).toFixed(1)}</span>
      {!compact ? <span className="text-amber-600">({count})</span> : null}
    </span>
  );
}

export function DriverReviewsModal(_props: {
  open: boolean;
  onClose: () => void;
  driver?: { id: number; name: string } | null;
}) {
  return null;
}

export function RateDriverModal(_props: {
  open: boolean;
  onClose: () => void;
  target?: RateDriverTarget | null;
  onSubmitted?: (payload: ReviewSavedPayload) => void;
}) {
  return null;
}
