"use client";

import { ReactElement } from "react";
import { Editor } from "@/components/pages/editor/editor";
import { ProjectData } from "grapesjs";

export default function EditorPage(): ReactElement {
  const handleSave = (data: ProjectData) => {
    console.log(data);
  };
  return (
    <div className="fixed inset-0">
      <Editor onSave={handleSave} />
    </div>
  );
}
