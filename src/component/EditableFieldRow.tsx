import React, { useLayoutEffect, useRef } from 'react';
import { FaPen } from 'react-icons/fa';

import InlineSaveStatus from './InlineSaveStatus';
import useInlineEditing from './useInlineEditing';
import ValueTooltip from './ValueTooltip';

export type SaveStatus = 'pending' | 'saving' | 'saved' | 'error' | string | null | undefined;

type EditableFieldRowProps = {
  label?: React.ReactNode;
  editable: boolean;
  control?: React.ReactNode;
  /**
   * Use for a composite input while keeping this row's shared inline-edit
   * lifecycle, label geometry, typography, status, and edit glyph.
   */
  renderControl?: (args: { editing: boolean; onBlur: (onOutsideBlur?: () => void) => void }) => React.ReactNode;
  readOnlyValue?: React.ReactNode;
  valueTooltip?: string;
  readOnlyInputValue?: string | number | string[];
  placeholderDisplay?: boolean;
  status?: SaveStatus;
  action?: React.ReactNode;
  actionPlacement?: 'inline' | 'stacked';
  labelWidth?: string;
  fieldMaxWidth?: string;
  savingTitle?: string;
  errorTitle?: string;
  className?: string;
};

const PenIcon = FaPen as React.ComponentType;

export default function EditableFieldRow({
  label,
  editable,
  control,
  renderControl,
  readOnlyValue,
  valueTooltip,
  readOnlyInputValue,
  placeholderDisplay = false,
  status = null,
  action = null,
  actionPlacement = 'inline',
  labelWidth = '7rem',
  fieldMaxWidth = '16rem',
  savingTitle = 'Saving',
  errorTitle = 'Save failed',
  className = 'mb-2',
}: EditableFieldRowProps) {
  const { editing, beginEditing, endEditing, editRootRef } = useInlineEditing(editable);
  const focusInputOnEdit = useRef(false);

  useLayoutEffect(() => {
    if (!editing || !focusInputOnEdit.current) return;
    focusInputOnEdit.current = false;
    editRootRef.current?.querySelector<HTMLElement>('.inline-editable-active-input')?.focus();
  }, [editing, editRootRef]);

  const finishCompositeEditing = (onOutsideBlur?: () => void) => {
    window.setTimeout(() => {
      if (editRootRef.current?.contains(document.activeElement)) return;
      onOutsideBlur?.();
      endEditing();
    }, 0);
  };

  const controlProps = React.isValidElement(control)
    ? control.props as {
      className?: string;
      onBlur?: (event: React.FocusEvent<HTMLElement>) => void;
      value?: string | number | string[];
      multiple?: boolean;
    }
    : {};
  const isSelectControl = Boolean(controlProps.multiple) || Boolean(
    React.isValidElement(control) && control.type && String(control.type).includes('Select'),
  );
  const editableControl = renderControl
    ? renderControl({ editing, onBlur: finishCompositeEditing })
    : React.isValidElement(control)
    ? React.cloneElement(control as React.ReactElement<Record<string, unknown>>, {
      autoFocus: editing,
      readOnly: !editing,
      disabled: !editing && isSelectControl,
      value: editing ? controlProps.value : (readOnlyInputValue ?? controlProps.value),
      className: `${controlProps.className || ''} inline-editable-input ${editing ? 'inline-editable-active-input' : 'inline-editable-readonly-input'} ${!editing && placeholderDisplay ? 'description-placeholder' : ''}`.trim(),
      onBlur: (event: React.FocusEvent<HTMLElement>) => {
        controlProps.onBlur?.(event);
        endEditing();
      },
    })
    : control;

  const field = editable ? (
    <div
      ref={editRootRef}
      className={`inline-editable-control ${editing ? 'inline-editable-active' : 'inline-editable-readonly'}`}
      tabIndex={!editing && valueTooltip ? 0 : undefined}
      onClick={() => {
        if (!editing) beginEditing();
      }}
      onKeyDown={event => {
        if (!editing && valueTooltip && event.target === event.currentTarget && ['Enter', ' ', 'ArrowDown'].includes(event.key)) {
          event.preventDefault();
          focusInputOnEdit.current = true;
          beginEditing();
        }
      }}
    >
      {editableControl}
      {!editing && (
        <span className="inline-editable-glyph" aria-hidden="true">
          <PenIcon />
        </span>
      )}
      {(status || action) && (
        actionPlacement === 'stacked' ? (
          <div className="d-flex align-items-center gap-2 mt-2">
            {status && <InlineSaveStatus status={status} savingTitle={savingTitle} errorTitle={errorTitle} />}
            {!status && action}
          </div>
        ) : (
          <span className="inline-editable-status">
            {status && <InlineSaveStatus status={status} savingTitle={savingTitle} errorTitle={errorTitle} />}
            {!status && action}
          </span>
        )
      )}
    </div>
  ) : (
    <div
      className={`small text-start px-1 py-1 ${placeholderDisplay ? 'description-placeholder' : ''}`.trim()}
      tabIndex={valueTooltip ? 0 : undefined}
    >
      {readOnlyValue}
    </div>
  );

  return (
    <div className={`d-flex align-items-center gap-3 ${className}`.trim()}>
      {label !== undefined && label !== null && (
        <div className="inline-editable-row-label text-start small fw-semibold" style={{ width: labelWidth }}>
          {label}
        </div>
      )}
      <div className="small" style={{ width: '100%', maxWidth: fieldMaxWidth }}>
        {valueTooltip === undefined ? field : (
          <ValueTooltip text={editing ? '' : valueTooltip}>{field}</ValueTooltip>
        )}
      </div>
    </div>
  );
}
