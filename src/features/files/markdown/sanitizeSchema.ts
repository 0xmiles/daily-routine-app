import { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";

/**
 * GitHub's own HTML allow-list (rehype-sanitize's default: no <script>, no
 * on* handlers, only http(s)/mailto links), plus the classes remark-math puts on
 * formulas so rehype-katex, which runs after it, can still find them.
 */
export const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-./, "math-inline", "math-display"]],
  },
};
