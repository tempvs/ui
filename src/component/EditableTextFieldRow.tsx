import React from 'react';
import { Form } from 'react-bootstrap';

import EditableFieldRow, { SaveStatus } from './EditableFieldRow';

type EditableTextFieldRowProps = {
  label?: React.ReactNode;
  editable: boolean;
  value?: string | number | string[];
  readOnlyValue?: React.ReactNode;
  readOnlyInputValue?: string | number | string[];
  placeholderDisplay?: boolean;
  onChange?: React.ChangeEventHandler<HTMLInputElement>;
  onBlur?: React.FocusEventHandler<HTMLInputElement>;
  status?: SaveStatus;
  placeholder?: string;
  type?: string;
  inputAs?: React.ElementType;
  className?: string;
  fieldMaxWidth?: string;
  savingTitle?: string;
  errorTitle?: string;
};

export default function EditableTextFieldRow({
  label,
  editable,
  value,
  readOnlyValue,
  readOnlyInputValue,
  placeholderDisplay = false,
  onChange,
  onBlur,
  status = null,
  placeholder,
  type = 'text',
  inputAs,
  className = 'mb-2',
  fieldMaxWidth = '100%',
  savingTitle = 'Saving',
  errorTitle = 'Save failed',
}: EditableTextFieldRowProps) {
  return (
    <EditableFieldRow
      label={label}
      editable={editable}
      control={(
        <Form.Control
          as={inputAs}
          type={type}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
        />
      )}
      readOnlyValue={readOnlyValue}
      readOnlyInputValue={readOnlyInputValue}
      placeholderDisplay={placeholderDisplay}
      status={status}
      fieldMaxWidth={fieldMaxWidth}
      className={className}
      savingTitle={savingTitle}
      errorTitle={errorTitle}
    />
  );
}
