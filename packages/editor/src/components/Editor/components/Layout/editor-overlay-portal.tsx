import { FC, PropsWithChildren } from "react";
import { createPortal } from "react-dom";

const id = "editor-overlay";

export const EditorOverlayPortal: FC<PropsWithChildren> = ({ children }) => {
  return createPortal(children, document.getElementById(id) || document.body);
};

export const EditorOverlayTarget: FC<{ className: string }> = ({ className }) => {
  return <div id={id} className={className}></div>;
};
