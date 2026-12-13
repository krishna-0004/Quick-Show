import React from "react";

export const SkeletonBlock = ({ className = "" }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse bg-white/[0.06] rounded-xl ${className}`}
  />
);

export const MovieGridSkeleton = ({ count = 8 }) => (
  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-6">
    {Array.from({ length: count }).map((_, idx) => (
      <div
        key={idx}
        className="bg-[#15151C] border border-white/[0.06] rounded-2xl overflow-hidden p-3 space-y-3"
      >
        <SkeletonBlock className="aspect-[2/3] w-full rounded-xl" />
        <SkeletonBlock className="h-4 w-3/4" />
        <SkeletonBlock className="h-3 w-1/2" />
        <SkeletonBlock className="h-9 w-full rounded-xl" />
      </div>
    ))}
  </div>
);

export const HeroSkeleton = () => (
  <div className="relative rounded-3xl overflow-hidden bg-[#15151C] border border-white/[0.06] p-6 sm:p-10 lg:p-14 min-h-[380px] sm:min-h-[450px] lg:min-h-[500px] flex items-center">
    <div className="w-full max-w-2xl space-y-4">
      <SkeletonBlock className="h-6 w-28 rounded-full" />
      <SkeletonBlock className="h-12 w-3/4" />
      <SkeletonBlock className="h-4 w-1/2" />
      <SkeletonBlock className="h-16 w-full" />
      <div className="flex gap-3 pt-2">
        <SkeletonBlock className="h-11 w-36 rounded-xl" />
        <SkeletonBlock className="h-11 w-36 rounded-xl" />
      </div>
    </div>
  </div>
);
