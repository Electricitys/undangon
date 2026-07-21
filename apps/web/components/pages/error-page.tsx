import { type LucideIcon } from "lucide-react";
import { FC, ReactNode } from "react";

type ErrorPageProps = {
  label?: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
};

export const ErrorPage: FC<ErrorPageProps> = ({
  label,
  description,
  icon: Icon,
  action
}) => {
  return (
    <div className="fixed inset-0 flex items-center justify-center">
      <div className="flex flex-col items-center gap-2">
        {Icon && <Icon className="size-12" />}
        {label && (
          <div className="text-sm font-semibold text-muted-foreground">
            {label}
          </div>
        )}
        {description && (
          <div className="text-sm text-muted-foreground">{description}</div>
        )}
        {action && <div className="mt-4">{action}</div>}
      </div>
    </div>
  );
};
