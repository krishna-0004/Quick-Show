import { Movie } from "../models/Movie.mjs";
import { uploadImageFromUrl, deleteImage } from "../config/cloudinary.mjs";
import {
  getCacheVersion,
  bumpCacheVersion,
  getCachedJson,
  setCachedJson,
  deleteCacheKey,
  stableQueryString,
} from "../utils/cache.mjs";

export const addMovie = async (req, res, next) => {
  try {
    const {
      title,
      description,
      language,
      genre,
      duration,
      releaseDate,
      trailerUrl,
      posterUrl,
      status,
      bookingStatus,
    } = req.body;

    if (!posterUrl) {
      return res.status(400).json({ message: "Poster URL is required" });
    }

    const poster = await uploadImageFromUrl(posterUrl, "movies");

    const movie = await Movie.create({
      title,
      description,
      language,
      genre,
      duration,
      releaseDate,
      trailerUrl,
      poster,
      status,
      bookingStatus,
    });

    await bumpCacheVersion("movies");
    res.status(201).json({ success: true, movie });
  } catch (err) {
    next(err);
  }
};

export const updateMovie = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      title,
      description,
      language,
      genre,
      duration,
      releaseDate,
      trailerUrl,
      posterUrl,
      status,
      bookingStatus,
    } = req.body;

    const movie = await Movie.findById(id);
    if (!movie) return res.status(404).json({ message: "Movie not found" });

    if (posterUrl && posterUrl !== movie.poster.url) {
      await deleteImage(movie.poster.public_id);
      const newPoster = await uploadImageFromUrl(posterUrl, "movies");
      movie.poster = newPoster;
    }

    if (title !== undefined) movie.title = title;
    if (description !== undefined) movie.description = description;
    if (language !== undefined) movie.language = language;
    if (genre !== undefined) movie.genre = Array.isArray(genre) ? genre : [genre];
    if (duration !== undefined) movie.duration = duration;
    if (releaseDate !== undefined) movie.releaseDate = releaseDate;
    if (trailerUrl !== undefined) movie.trailerUrl = trailerUrl;
    if (status !== undefined) movie.status = status;
    if (bookingStatus !== undefined) movie.bookingStatus = bookingStatus;

    await movie.save();

    await deleteCacheKey(`movie:${id}`);
    await bumpCacheVersion("movies");

    res.json({ success: true, movie });
  } catch (err) {
    next(err);
  }
};

export const deleteMovie = async (req, res, next) => {
  try {
    const { id } = req.params;

    const movie = await Movie.findById(id);
    if (!movie) {
      return res.status(404).json({ message: "Movie not found" });
    }

    if (movie.poster?.public_id) {
      await deleteImage(movie.poster.public_id);
    }

    await movie.deleteOne();

    await deleteCacheKey(`movie:${id}`);
    await bumpCacheVersion("movies");

    res.json({ success: true, message: "Movie deleted successfully" });
  } catch (err) {
    next(err);
  }
};

export const getMovies = async (req, res, next) => {
  try {
    const qObj = req.validatedQuery || req.query;
    const page = Math.max(1, Number(qObj.page || 1));
    const limit = Math.min(100, Math.max(1, Number(qObj.limit || 24)));
    const skip = (page - 1) * limit;

    const version = await getCacheVersion("movies");
    const rawKey = `movies:v${version}:${stableQueryString({ ...qObj, page, limit })}`;

    const cached = await getCachedJson(rawKey);
    if (cached) return res.json(cached);

    const { bookingStatus, status, language, genre, q } = qObj;
    const filter = {};
    if (status) filter.status = status;
    if (bookingStatus) filter.bookingStatus = bookingStatus;
    if (language) filter.language = language;
    if (genre) filter.genre = genre;
    if (q) filter.$text = { $search: q };

    const [movies, total] = await Promise.all([
      Movie.find(filter)
        .sort({ releaseDate: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Movie.countDocuments(filter),
    ]);

    const response = {
      success: true,
      count: movies.length,
      movies,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };

    await setCachedJson(rawKey, response, 300);
    res.json(response);
  } catch (err) {
    next(err);
  }
};

export const getMovieById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const rawKey = `movie:${id}`;

    const cached = await getCachedJson(rawKey);
    if (cached) return res.json(cached);

    const movie = await Movie.findById(id).lean();
    if (!movie) {
      return res.status(404).json({ success: false, message: "Movie not found" });
    }

    const response = { success: true, movie };
    await setCachedJson(rawKey, response, 600);

    res.json(response);
  } catch (err) {
    next(err);
  }
};
