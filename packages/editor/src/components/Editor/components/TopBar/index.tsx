import { WithEditor } from "../../provider";
import { ActionBar } from "./action-bar";
import { DeviceSwitcher } from "./device-switcher";
import { TitleBar } from "./title";

export const EditorTopBar = () => {
  return (
    <div className="h-12 flex border-b items-center">
      <WithEditor>
        <TitleBar />
        <div className="grow"></div>
        {/* Centred between the title and the actions: the viewport is a property
            of what you are looking at, not one of the things you can do to it. */}
        <DeviceSwitcher />
        <div className="grow"></div>
        <ActionBar />
      </WithEditor>
    </div>
  );
};
