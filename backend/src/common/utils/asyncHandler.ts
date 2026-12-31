import { Request, Response, NextFunction } from "express";
import { runInRequestContext } from "./request-context";

type AsyncHandlerFn = (
  req: Request,
  res: Response,
  next: NextFunction
) => Promise<any>;

const asyncHandler = (fn: AsyncHandlerFn) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // Entered here, after any upload parsing, which would lose a context set earlier in the chain.
    runInRequestContext({ ip: req.ip ?? null }, () => Promise.resolve(fn(req, res, next)).catch(next));
  };
};

export default asyncHandler;