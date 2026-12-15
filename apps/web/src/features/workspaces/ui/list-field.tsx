import { Plus, Trash2 } from 'lucide-react';
import { LABEL, label } from '../../../shared/copy/copy';
import { Button } from '../../../shared/ui/button';
import { IconButton } from '../../../shared/ui/icon-button';

interface ListFieldProps {
  labelText: string;
  items: string[];
  error?: string;
  onChange: (items: string[]) => void;
}

const MAX_ITEMS = 20;

export function ListField({ labelText, items, error, onChange }: ListFieldProps) {
  const updateAt = (index: number, value: string) => {
    onChange(items.map((item, i) => (i === index ? value : item)));
  };
  const removeAt = (index: number) => {
    onChange(items.filter((_, i) => i !== index));
  };
  const addItem = () => {
    onChange([...items, '']);
  };

  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="field-label">{labelText}</legend>
      <div className="flex flex-col gap-2">
        {items.map((item, index) => {
          const inputId = `list-${labelText.replace(/\s+/g, '-').toLowerCase()}-${index}`;
          return (
            <div key={index} className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <label className="field-label" htmlFor={inputId}>
                  {labelText} {index + 1}
                </label>
                <input
                  id={inputId}
                  className="field-input"
                  value={item}
                  maxLength={500}
                  onChange={(event) => updateAt(index, event.target.value)}
                />
              </div>
              <IconButton
                label={label('removeItem', { field: labelText, index: index + 1 })}
                onClick={() => removeAt(index)}
                className="mb-0.5"
              >
                <Trash2 size={16} strokeWidth={1.75} aria-hidden="true" />
              </IconButton>
            </div>
          );
        })}
      </div>
      {error ? (
        <p className="field-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-2">
        <Button variant="secondary" onClick={addItem} disabled={items.length >= MAX_ITEMS}>
          <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
          {LABEL.addItem}
        </Button>
      </div>
    </fieldset>
  );
}
