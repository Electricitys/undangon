import { ActionBar } from "./action-bar";
import { TitleBar } from "./title";

export const EditorTopBar = () => {
  return (
    <div className="h-12 flex border-b items-center">
      <TitleBar />
      <div className="grow"></div>
      <ActionBar />
    </div>
  );
};
