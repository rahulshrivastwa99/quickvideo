// @ts-check
import { z } from 'zod';

/** An error the app knows how to explain. The code is stable, the message is for developers. */
export class ApiError extends Error {
  /** @param {number} status @param {string} code @param {string} [message] */
  constructor(status, code, message) {
    super(message || code);
    this.statusCode = status;
    this.code = code;
  }
}

/** @template {z.ZodType} T @param {T} schema @param {unknown} data @returns {z.infer<T>} */
export function parse(schema, data) {
  const r = schema.safeParse(data ?? {});
  if (r.success) return r.data;
  const i = r.error.issues[0];
  throw new ApiError(400, 'invalid', `${i.path.join('.') || 'request'}: ${i.message}`);
}
export const Id = z.object({ id: z.uuid() });
