import { useEditor } from "@grapesjs/react";
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from "@repo/ui/components/ui/menubar";

export const TopMenuBar = () => {
  const editor = useEditor();
  const handleNewPage = () => {
    const PageManager = editor.Pages;
    const newPage = PageManager.add({
      name: `New page`,
      component: `<h1>Page content</h1>`,
    });
    if (newPage) PageManager.select(newPage);
  };
  const handleSave = () => {
    editor.Commands.run("core:save-project");
  };
  const handleSaveAsHTML = () => {
    editor.Commands.run("core:save-project-as-html");
  };
  const topbar_options = [
    {
      name: "File",
      contents: [
        {
          name: "New Page",
          onClick: handleNewPage,
        },
        { type: "separator" },
        {
          name: "Save",
          onClick: handleSave,
        },
        {
          name: "Save as HTML",
          onClick: handleSaveAsHTML,
        },
      ],
    },
    {
      name: "Edit",
      contents: [],
    },
    {
      name: "Select",
      contents: [],
    },
  ];
  return (
    <Menubar className="border-none shadow-none">
      {topbar_options.map((item, idx) => (
        <MenubarMenu key={item.name}>
          <MenubarTrigger>{item.name}</MenubarTrigger>
          <MenubarContent>
            {item.contents.map((i, idx) => {
              if (i.type === "separator") return <MenubarSeparator key={idx} />;
              return (
                <MenubarItem key={idx} onClick={() => i.onClick?.()}>
                  {i.name}
                </MenubarItem>
              );
            })}
          </MenubarContent>
        </MenubarMenu>
      ))}
    </Menubar>
  );
};
