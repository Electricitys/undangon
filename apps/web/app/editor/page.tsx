import Image, { type ImageProps } from "next/image";
import styles from "./page.module.css";
import { Button } from "@repo/ui/components/ui/button";
import { ReactElement } from "react";
import { Editor } from "../../components/pages/editor/editor";

export default function EditorPage(): ReactElement {
  return (
    <div className="fixed inset-0">
      <Editor />
    </div>
  );
}
