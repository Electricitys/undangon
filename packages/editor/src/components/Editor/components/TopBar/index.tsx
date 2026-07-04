import { WithEditor } from "../../provider";
import { ActionBar } from "./action-bar";
import { TitleBar } from "./title";

export const EditorTopBar = () => {
  return (
    <div className="h-12 flex border-b items-center">
      <WithEditor>
        <TitleBar />
        <div className="grow"></div>
        <ActionBar />
      </WithEditor>
    </div>
  );
};
