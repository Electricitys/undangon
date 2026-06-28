import { Canvas as GjsCanvas } from "@grapesjs/react";

export const Canvas = () => {
  return (
    <div className=" p-4 w-full h-px grow bg-muted dark:bg-muted-foreground">
      <GjsCanvas />
    </div>
  );
};
