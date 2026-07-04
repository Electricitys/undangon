import * as React from "react";

import { cn } from "@repo/ui/lib/utils";
import { cva, VariantProps } from "class-variance-authority";

const inputVariants = cva("", {
  variants: {
    size: {
      default: "h-9",
      sm: "h-8",
      lg: "h-10",
    },
  },
  defaultVariants: {
    size: "default",
  },
});

interface InlineEditProps
  extends
    Omit<React.ComponentProps<"input">, "value" | "defaultValue" | "size">,
    VariantProps<typeof inputVariants> {
  size?: "default" | "sm" | "lg" | null;
  value: string;
  onChangeValue?: (value: string) => void;
}

function InlineEdit({
  className,
  size,
  type,
  value,
  onChangeValue,
  placeholder,
  ...props
}: InlineEditProps) {
  const [isEditing, setIsEditing] = React.useState(false);
  const [tempValue, setTempValue] = React.useState(value);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    setTempValue(value);
  }, [value]);

  React.useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleBlur = () => {
    setIsEditing(false);
    if (tempValue !== value && onChangeValue) {
      onChangeValue(tempValue);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      inputRef.current?.blur();
    } else if (e.key === "Escape") {
      setTempValue(value);
      setIsEditing(false);
    }
  };

  if (!isEditing) {
    return (
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsEditing(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            setIsEditing(true);
          }
        }}
        className={cn(
          "inline-flex items-center cursor-pointer hover:bg-muted/50 rounded-md px-3 py-1 text-base md:text-sm min-h-9 w-full border border-transparent transition-colors break-all",
          size === "sm" && "min-h-8 text-sm px-2",
          size === "lg" && "min-h-10 text-lg px-4",
          className,
        )}
      >
        {value || (
          <span className="text-muted-foreground">
            {placeholder || "Click to edit..."}
          </span>
        )}
      </div>
    );
  }

  return (
    <input
      ref={inputRef}
      type={type}
      data-slot="input"
      value={tempValue}
      onChange={(e) => setTempValue(e.target.value)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={cn(
        "file:text-foreground placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground dark:bg-input/30 border-input h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        "focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px]",
        "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
        inputVariants({ size, className }),
      )}
      {...props}
    />
  );
}

export { InlineEdit };
