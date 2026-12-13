import { Router } from "express";
import { z } from "zod";
import {
  addMovie,
  updateMovie,
  deleteMovie,
  getMovies,
  getMovieById,
} from "../controllers/movieController.mjs";
import { getMovieReviews, upsertMovieReview } from "../controllers/reviewController.mjs";

import { requireAuth, requireRole } from "../middlewares/auth.mjs";
import { createLimiter, parseRateLimitNumber } from "../middlewares/rateLimit.mjs";
import { validate, objectIdSchema } from "../middlewares/validate.mjs";

const router = Router();

// Rate limiter for reads
const movieLimiter = createLimiter({
  max: parseRateLimitNumber("RATE_LIMIT_MOVIE_MAX", 100),
  prefix: "rl:movies:",
});

const movieIdParams = z.object({ id: objectIdSchema });

const movieQuerySchema = z.object({
  status: z.enum(["now_showing", "coming_soon", "expired"]).optional(),
  bookingStatus: z.enum(["open", "closed"]).optional(),
  language: z.string().trim().max(50).optional(),
  genre: z.string().trim().max(50).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  _bench: z.string().max(20).optional(),
});

const reviewQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

const reviewBodySchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});

const optionalDuration = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
  z.number().int().positive().max(600).optional()
);

const movieBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
  language: z.string().trim().max(60).optional(),
  genre: z.union([
    z.array(z.string().trim().min(1)).min(1),
    z
      .string()
      .trim()
      .min(1)
      .transform((s) =>
        s
          .split(",")
          .map((g) => g.trim())
          .filter(Boolean)
      ),
  ]),
  duration: optionalDuration,
  releaseDate: z.coerce.date(),
  trailerUrl: z.string().trim().url().optional().or(z.literal("")),
  posterUrl: z.string().trim().url(),
  status: z.enum(["now_showing", "coming_soon", "expired"]).optional(),
  bookingStatus: z.enum(["open", "closed"]).optional(),
});

const updateMovieBodySchema = movieBodySchema.partial();

router.get("/", movieLimiter, validate({ query: movieQuerySchema }), getMovies);
router.get(
  "/:id/reviews",
  movieLimiter,
  validate({ params: movieIdParams, query: reviewQuerySchema }),
  getMovieReviews
);
router.post(
  "/:id/reviews",
  requireAuth,
  validate({ params: movieIdParams, body: reviewBodySchema }),
  upsertMovieReview
);
router.get("/:id", movieLimiter, validate({ params: movieIdParams }), getMovieById);

router.post("/", requireAuth, requireRole("admin"), validate({ body: movieBodySchema }), addMovie);
router.put(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validate({ params: movieIdParams, body: updateMovieBodySchema }),
  updateMovie
);
router.delete(
  "/:id",
  requireAuth,
  requireRole("admin"),
  validate({ params: movieIdParams }),
  deleteMovie
);

export default router;
