import type { ComponentPropsWithRef } from "react";
import "./aliasInput.css";

export default function AliasInput({
  value,
  readOnly,
  disabled,
  ...props
}: ComponentPropsWithRef<"input">) {
  const showPrefix = Boolean(value) || (!readOnly && !disabled);

  return (
    <div className={`alias-input${showPrefix ? " alias-input-prefixed" : ""}`}>
      {showPrefix && (
        <span className="alias-input-prefix" aria-hidden="true">@</span>
      )}
      <input {...props} value={value} readOnly={readOnly} disabled={disabled} />
    </div>
  );
}
