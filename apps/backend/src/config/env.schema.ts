import { z } from 'zod';

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().prefault(3000),
    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    POKEAPI_BASE_URL: z.url('POKEAPI_BASE_URL must be a valid URL'),
    POKEAPI_TIMEOUT_MS: z.coerce.number().int().positive().prefault(5000),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    RENDER: z.stringbool().default(false),
    RENDER_EXTERNAL_HOSTNAME: z.hostname().toLowerCase().optional(),
    ALLOWED_HOSTS: z
      .string()
      .transform((value) => value.split(',').map((host) => host.trim()))
      .pipe(z.array(z.hostname().toLowerCase()).min(1))
      .optional(),
    CORS_ORIGIN_MAIN: z
      .url({ protocol: /^https$/ })
      .refine((origin) => URL.parse(origin)?.origin === origin, 'Expected an HTTPS origin')
      .optional(),
    CORS_ORIGIN_REGEX: z
      .string()
      .trim()
      .min(1)
      .transform((value, ctx) => {
        try {
          return new RegExp(value);
        } catch {
          ctx.issues.push({ code: 'custom', message: 'Invalid origin regex', input: value });
          return z.NEVER;
        }
      })
      .optional(),
  })
  .superRefine((env, ctx) => {
    if (!env.RENDER) return;

    for (const key of ['ALLOWED_HOSTS', 'CORS_ORIGIN_MAIN', 'CORS_ORIGIN_REGEX'] as const) {
      if (env[key] === undefined) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'Required on Render' });
      }
    }
  });

export type EnvVars = z.infer<typeof envSchema>;
