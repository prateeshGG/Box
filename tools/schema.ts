import { z } from 'zod';

export const CoordSchema = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);

export const BridgeSchema = z
  .object({
    id: z.number().int().min(0).max(2),
    open: z.boolean(),
    cells: z.array(CoordSchema).min(1),
  })
  .strict();

export const SwitchTargetSchema = z
  .object({
    bridge: z.number().int().min(0).max(2),
    action: z.enum(['toggle', 'open', 'close']),
  })
  .strict();

export const SwitchSchema = z
  .object({
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    type: z.enum(['soft', 'heavy']),
    targets: z.array(SwitchTargetSchema).min(1),
  })
  .strict();

export const SplitterSchema = z
  .object({
    x: z.number().int().nonnegative(),
    y: z.number().int().nonnegative(),
    a: CoordSchema,
    b: CoordSchema,
  })
  .strict();

export const MechanicSchema = z.enum([
  'fragile',
  'soft-switch',
  'heavy-switch',
  'bridge',
  'splitter',
]);

export const MetricsSchema = z
  .object({
    states: z.number().int().positive(),
    optimalSolutions: z.number().int().positive(),
    deadStateRatio: z.number().min(0).max(1),
    difficulty: z.number().nonnegative(),
  })
  .strict();

export const GridRowSchema = z
  .string()
  .min(2)
  .max(16)
  .regex(/^[-nf]+$/, "Grid rows may only contain '-', 'n', or 'f'");

export const LevelSchema = z
  .object({
    id: z.number().int().positive(),
    chapter: z.number().int().positive(),
    chapterName: z.string().min(1),
    name: z.string().min(1),
    w: z.number().int().min(2).max(16),
    h: z.number().int().min(2).max(16),
    grid: z.array(GridRowSchema).min(2).max(16),
    start: CoordSchema,
    goal: CoordSchema,
    bridges: z.array(BridgeSchema).max(3),
    switches: z.array(SwitchSchema),
    splitters: z.array(SplitterSchema),
    par: z.number().int().positive(),
    stars: z.tuple([
      z.number().int().positive(),
      z.number().int().positive(),
      z.number().int().positive(),
    ]),
    solution: z.string().min(1).regex(/^[LRUDS]+$/, 'Solution must contain only L, R, U, D, S'),
    mechanics: z.array(MechanicSchema),
    metrics: MetricsSchema,
    hash: z.string().regex(/^[0-9a-f]{16}$/, 'Level hash must be a 16-character lowercase hex string'),
  })
  .strict()
  .superRefine((lv, ctx) => {
    const inBounds = (x: number, y: number): boolean => x >= 0 && x < lv.w && y >= 0 && y < lv.h;

    if (lv.grid.length !== lv.h) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['grid'],
        message: `grid height ${lv.grid.length} does not match h=${lv.h}`,
      });
    }

    lv.grid.forEach((row, y) => {
      if (row.length !== lv.w) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['grid', y],
          message: `grid row ${y} width ${row.length} does not match w=${lv.w}`,
        });
      }
    });

    if (!inBounds(lv.start[0], lv.start[1])) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['start'],
        message: 'start coordinate out of bounds',
      });
    }

    if (!inBounds(lv.goal[0], lv.goal[1])) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['goal'],
        message: 'goal coordinate out of bounds',
      });
    }

    lv.bridges.forEach((b, i) => {
      if (b.id !== i) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bridges', i, 'id'],
          message: `bridge id ${b.id} must equal index ${i}`,
        });
      }
      b.cells.forEach((c, ci) => {
        if (!inBounds(c[0], c[1])) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['bridges', i, 'cells', ci],
            message: 'bridge cell coordinate out of bounds',
          });
        }
      });
    });

    lv.switches.forEach((s, i) => {
      if (!inBounds(s.x, s.y)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['switches', i],
          message: 'switch coordinate out of bounds',
        });
      }
      s.targets.forEach((t, ti) => {
        if (t.bridge >= lv.bridges.length) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['switches', i, 'targets', ti, 'bridge'],
            message: `switch target bridge ${t.bridge} does not exist`,
          });
        }
      });
    });

    lv.splitters.forEach((sp, i) => {
      if (!inBounds(sp.x, sp.y)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['splitters', i],
          message: 'splitter coordinate out of bounds',
        });
      }
      if (!inBounds(sp.a[0], sp.a[1])) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['splitters', i, 'a'],
          message: 'splitter cube a out of bounds',
        });
      }
      if (!inBounds(sp.b[0], sp.b[1])) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['splitters', i, 'b'],
          message: 'splitter cube b out of bounds',
        });
      }
    });

    if (lv.solution.length !== lv.par) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['solution'],
        message: `solution length ${lv.solution.length} must equal par ${lv.par}`,
      });
    }

    if (!(lv.stars[0] <= lv.stars[1] && lv.stars[1] <= lv.stars[2])) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['stars'],
        message: 'stars thresholds must be non-decreasing',
      });
    }
  });

export const LevelPackSchema = z
  .object({
    schema: z.literal(1),
    generator: z.number().int().positive(),
    seed: z.number().int(),
    count: z.number().int().nonnegative(),
    levels: z.array(LevelSchema),
    packHash: z.string().regex(/^[0-9a-f]{64}$/, 'packHash must be a 64-character lowercase hex SHA-256'),
  })
  .strict()
  .superRefine((pack, ctx) => {
    if (pack.levels.length !== pack.count) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['count'],
        message: `pack count ${pack.count} does not match levels.length ${pack.levels.length}`,
      });
    }
  });

export type LevelRecord = z.infer<typeof LevelSchema>;
export type LevelPack = z.infer<typeof LevelPackSchema>;
