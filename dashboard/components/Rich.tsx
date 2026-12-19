import { Fragment } from "react";
import type { RichText } from "@/lib/i18n";

/** Renders a dictionary sentence: plain text, with {b} parts in bold and {code} parts as code. */
export function Rich({ text }: { text: RichText }) {
  return (
    <>
      {text.map((p, i) => (
        <Fragment key={i}>
          {typeof p === "string" ? p : "b" in p ? <b>{p.b}</b> : <code>{p.code}</code>}
        </Fragment>
      ))}
    </>
  );
}
