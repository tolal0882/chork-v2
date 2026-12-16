import { useState, type HTMLInputTypeAttribute, type InputHTMLAttributes, type ReactNode } from 'react';
import type { FieldMessage } from '../useForm';

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  message?: FieldMessage;
  type?: HTMLInputTypeAttribute;
  icon?: string;
  autoComplete?: string;
  placeholder?: string;
  inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode'];
  name?: string;
  children?: ReactNode;
  className?: string;
}

/** A labelled input with its validation message, matching the prototype markup. */
export function Field({ id, label, value, onChange, message, type = 'text', icon, className = '', children, ...input }: FieldProps) {
  const invalid = Boolean(message?.error);
  const valid = Boolean(message?.checked) && !invalid && Boolean(value);
  const classes = `field${className ? ` ${className}` : ''}${invalid ? ' invalid' : ''}${valid ? ' valid' : ''}`;
  return (
    <div className={classes}>
      <label htmlFor={id}>{label}</label>
      {icon && (
        <span className="field-icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <input
        id={id}
        type={type}
        value={value}
        aria-invalid={invalid}
        aria-describedby={`${id}Msg`}
        onChange={(event) => onChange(event.target.value)}
        {...input}
      />
      {children}
      <span className="field-message" id={`${id}Msg`}>
        {message?.error || message?.hint}
      </span>
    </div>
  );
}

/** Password input with the show/hide toggle. */
export function PasswordField(props: Omit<FieldProps, 'type' | 'children' | 'className'>) {
  const [shown, setShown] = useState(false);
  return (
    <Field {...props} type={shown ? 'text' : 'password'} className="password-field">
      <button
        className={`visibility${shown ? ' on' : ''}`}
        type="button"
        aria-label={shown ? 'Hide password' : 'Show password'}
        onClick={() => setShown((value) => !value)}
      />
    </Field>
  );
}

/** Country-code select paired with a phone input. */
export function PhoneField({
  codeId,
  hidden,
  ...field
}: Omit<FieldProps, 'type' | 'children' | 'className'> & { codeId: string; hidden?: boolean }) {
  return (
    <div className="phone-wrap" hidden={hidden}>
      <div className="field code-field">
        <label htmlFor={codeId}>Code</label>
        <select id={codeId} aria-label="Country code">
          <option>+855</option>
        </select>
      </div>
      <Field {...field} type="tel" inputMode="tel" />
    </div>
  );
}
