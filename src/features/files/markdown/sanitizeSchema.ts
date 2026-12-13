import { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";

/**
 * GitHub's own HTML allow-list (rehype-sanitize's default: no <script>, no
 * on* handlers, only http(s)/mailto links), plus the classes remark-math puts on
 * formulas so rehype-katex, which runs after it, can still find them.
 */
/** rehype-sanitize puts this before every id and name, so a document cannot clobber the page's own ids. */
export const SANITIZED_ID_PREFIX = defaultSchema.clobberPrefix ?? "user-content-";

export const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [["className", /^language-./, "math-inline", "math-display"]],
  },
};
