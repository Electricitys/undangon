import { Badge } from "@repo/ui/components/ui/badge";
import { Button } from "@repo/ui/components/ui/button";
import { InlineEdit } from "@repo/ui/components/ui/inline-edit";
import { CloudCheckIcon } from "lucide-react";
import { useState } from "react";

export const TitleBar = () => {
  const [value, setValue] = useState("Untitled");
  return (
    <div className="px-1 flex items-center gap-2">
      <InlineEdit
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="px-1"
      />
      <Badge variant={"outline"}>Draft</Badge>
      <Button size="icon-xs" variant={"ghost"}>
        <CloudCheckIcon />
      </Button>
    </div>
  );
};
