import { Review } from "../models/Review.mjs";
import { Movie } from "../models/Movie.mjs";
import { bumpCacheVersion, deleteCacheKey } from "../utils/cache.mjs";

export const getMovieReviews = async (req, res, next) => {
  try {
    const { id } = req.params;
    const page = Math.max(1, Number(req.validatedQuery?.page || req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.validatedQuery?.limit || req.query.limit || 10)));
    const skip = (page - 1) * limit;

    const [reviews, total] = await Promise.all([
      Review.find({ movieId: id })
        .populate("userId", "name picture")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Review.countDocuments({ movieId: id }),
    ]);

    res.json({
      success: true,
      reviews,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
    });
  } catch (err) {
    next(err);
  }
};

export const upsertMovieReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rating, comment } = req.body;

    const movieExists = await Movie.exists({ _id: id });
    if (!movieExists) {
      return res.status(404).json({ success: false, message: "Movie not found" });
    }

    const review = await Review.findOneAndUpdate(
      { movieId: id, userId: req.user._id },
      { rating, comment },
      { upsert: true, new: true, runValidators: true }
    );

    const [agg] = await Review.aggregate([
      { $match: { movieId: review.movieId } },
      { $group: { _id: "$movieId", avgRating: { $avg: "$rating" } } },
    ]);

    if (agg) {
      await Movie.findByIdAndUpdate(id, {
        rating: Number(agg.avgRating.toFixed(1)),
      });
      await deleteCacheKey(`movie:${id}`);
      await bumpCacheVersion("movies");
    }

    res.status(201).json({ success: true, review });
  } catch (err) {
    next(err);
  }
};
