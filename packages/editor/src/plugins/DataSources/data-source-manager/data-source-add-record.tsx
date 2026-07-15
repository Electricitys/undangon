"use client";

import { useEditor } from "@grapesjs/react";
import { Button } from "@repo/ui/components/ui/button";
import { EyeIcon } from "lucide-react";
import { FC } from "react";
import { useDataSource } from "./provider";
import { generateId } from "@repo/ui/lib/generate-id";

export const DataSourceAddRecord: FC<{ sourceId: string }> = ({ sourceId }) => {
  const { addRecord } = useDataSource();

  const handleClick = () => {
    console.log(`Adding record to source ${sourceId}`);
    addRecord(sourceId, {
      id: generateId(),
    });
  };

  return (
    <Button variant="outline" onClick={handleClick}>
      <EyeIcon />
      Add record
    </Button>
  );
};
