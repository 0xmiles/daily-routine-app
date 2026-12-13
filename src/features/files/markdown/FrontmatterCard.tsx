import type { Frontmatter, FrontmatterField, FrontmatterValue } from "../frontmatter";
import styles from "./MarkdownView.module.css";

export function FrontmatterCard({ frontmatter }: { frontmatter: Frontmatter }) {
  if (frontmatter.kind === "invalid") {
    return (
      <section className={styles.frontmatter} aria-label="frontmatter">
        <p className={styles.frontmatterError}>frontmatter를 읽지 못했습니다.</p>
        <pre className={styles.frontmatterRaw}>{frontmatter.raw}</pre>
      </section>
    );
  }
  if (frontmatter.title === null && frontmatter.fields.length === 0) return null;
  return (
    <section className={styles.frontmatter} aria-label="frontmatter">
      {frontmatter.title !== null && <p className={styles.frontmatterTitle}>{frontmatter.title}</p>}
      {frontmatter.fields.length > 0 && <FieldRows fields={frontmatter.fields} />}
    </section>
  );
}

function FieldRows({ fields }: { fields: FrontmatterField[] }) {
  return (
    <dl className={styles.fields}>
      {fields.map(({ key, value }) => (
        <div key={key} className={styles.field}>
          <dt className={styles.fieldKey}>{key}</dt>
          <dd className={styles.fieldValue}>
            <FieldValue value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function FieldValue({ value }: { value: FrontmatterValue }) {
  switch (value.kind) {
    case "text":
    case "date":
      return value.text;
    case "boolean":
      return <span aria-label={value.value ? "참" : "거짓"}>{value.value ? "✓" : "✗"}</span>;
    case "empty":
      return <span className={styles.fieldEmpty}>—</span>;
    case "list":
      return value.items.map((item, index) => (
        <span key={`${index}-${item}`} className={styles.chip}>
          {item}
        </span>
      ));
    case "nested":
      return <FieldRows fields={value.fields} />;
  }
}
