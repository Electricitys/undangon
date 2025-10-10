import * as React from "react";
import { PagesResultProps } from "@grapesjs/react";
import { Button } from "@repo/ui/components/ui/button";
import { cn } from "@repo/ui/lib/utils";
import { Trash2Icon } from "lucide-react";

export default function PageManager({
  pages,
  selected,
  add,
  select,
  remove,
}: PagesResultProps) {
  const addNewPage = () => {
    const nextIndex = pages.length + 1;
    add({
      name: `New page ${nextIndex}`,
      component: `<h1>Page content ${nextIndex}</h1>`,
    });
  };

  return (
    <div className="gjs-custom-page-manager">
      <div className="p-2 flex items-center">
        <h2 className="grow">Pages</h2>
        <Button type="button" variant={"outline"} onClick={addNewPage}>
          Add new page
        </Button>
      </div>
      {pages.map((page, index) => (
        <div
          key={page.getId()}
          className={cn(
            "flex items-center pr-2 border-b",
            index === 0 && "border-t"
          )}
        >
          <Button
            variant="ghost"
            className={cn(
              "flex-grow text-left justify-start",
              selected === page && "font-semibold"
            )}
            onClick={() => select(page)}
          >
            {page.getName() || "Untitled page"}
          </Button>
          <Button
            variant={selected === page ? "secondary" : "destructive"}
            size={"sm"}
            onClick={() => remove(page)}
            disabled={selected === page}
          >
            <Trash2Icon size={0.7} />
          </Button>
        </div>
      ))}
    </div>
  );
}
