import { z } from "zod";

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId format");

export const validate = (schemas = {}) => (req, res, next) => {
  try {
    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        return res.status(400).json({
          error: "Validation failed",
          details: result.error.issues.map((i) => ({
            location: "params",
            path: i.path.join("."),
            message: i.message,
          })),
        });
      }
      Object.assign(req.params, result.data);
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        return res.status(400).json({
          error: "Validation failed",
          details: result.error.issues.map((i) => ({
            location: "query",
            path: i.path.join("."),
            message: i.message,
          })),
        });
      }
      req.validatedQuery = result.data;
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({
          error: "Validation failed",
          details: result.error.issues.map((i) => ({
            location: "body",
            path: i.path.join("."),
            message: i.message,
          })),
        });
      }
      req.body = result.data;
    }

    next();
  } catch (err) {
    next(err);
  }
};
