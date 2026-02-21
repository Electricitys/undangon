import { Canvas } from "@grapesjs/react";

export const EditorCanvas = () => {
  return (
    <div className=" p-4 w-full h-px grow bg-muted dark:bg-muted-foreground">
      <Canvas />
    </div>
  );
};
