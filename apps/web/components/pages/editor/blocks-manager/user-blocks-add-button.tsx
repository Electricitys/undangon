import { dataProvider } from "@/components/providers/data-provider";
import { Block } from "@/components/providers/payload-types";
import { SelectVisibility } from "@/components/seragam/form/select-visibility";
import { useEditor } from "@grapesjs/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@repo/ui/components/ui/field";
import { Input } from "@repo/ui/components/ui/input";
import { Label } from "@repo/ui/components/ui/label";
import { useMutation } from "@tanstack/react-query";
import { PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import slugify from "slugify";
import { generateId } from "@repo/ui/lib/generate-id";
import { useDisclosure } from "@/components/hooks/use-disclosure";
import { Spinner } from "@repo/ui/components/ui/spinner";

const formSchema = z.object({
  title: z.string().min(5),
  description: z.string().optional(),
  visibility: z.string(),
});

type FormSchemaType = z.infer<typeof formSchema>;

const UserBlocksDialog = ({ onSubmit }: { onSubmit: () => void }) => {
  const editor = useEditor();

  const form = useForm({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      visibility: "private",
    },
  });

  const { mutate, isPending } = useMutation({
    mutationKey: ["blocks", "create"],
    mutationFn: async (
      values: FormSchemaType & {
        content: string;
      },
    ) => {
      const data: Pick<
        Block,
        "title" | "description" | "visibility" | "slug" | "content"
      > = {
        title: values.title,
        description: values.description,
        visibility: values.visibility as any,
        slug: `${slugify(values.title)}_${generateId()}`,
      };

      data.content = {
        id: data.slug as string,
        label: data.title,
        content: values.content,
      };

      const res = await dataProvider().create({
        resource: "blocks",
        variables: data,
      });
      return res;
    },
    onSuccess({ data }) {
      toast.success(`Block \`${data.title}\` was saved`);
      onSubmit();
    },
    onError() {},
  });

  const handleSubmit = () => {
    const values = form.getValues();
    const component = editor.getSelected();
    if (!component) {
      toast.warning("No selected content.");
      return;
    }
    const html = component.toHTML({ withProps: true });
    mutate({ ...values, content: html });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>Save current Block</DialogTitle>
      </DialogHeader>
      <form onSubmit={form.handleSubmit(handleSubmit)}>
        <FieldGroup>
          <Controller
            name="title"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="block-title">Title</FieldLabel>
                <Input
                  {...field}
                  id="block-title"
                  aria-invalid={fieldState.invalid}
                  autoComplete="off"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            name="description"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="block-description">Description</FieldLabel>
                <Input
                  {...field}
                  id="block-description"
                  aria-invalid={fieldState.invalid}
                  autoComplete="off"
                  placeholder="optional"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
          <Controller
            name="visibility"
            control={form.control}
            render={({ field, fieldState }) => (
              <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor="block-visibility">Visibility</FieldLabel>
                <SelectVisibility
                  {...field}
                  id="block-visibility"
                  aria-invalid={fieldState.invalid}
                  autoComplete="off"
                />
                {fieldState.invalid && (
                  <FieldError errors={[fieldState.error]} />
                )}
              </Field>
            )}
          />
        </FieldGroup>
        <button className="hidden" type="submit" />
      </form>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant={"ghost"}>
            Close
          </Button>
        </DialogClose>
        <Button type="submit" onClick={form.handleSubmit(handleSubmit)}>
          {isPending ? <Spinner /> : "Save Block"}
        </Button>
      </DialogFooter>
    </>
  );
};

export const UserBlocksAddButton = () => {
  const editor = useEditor();
  const [isSelected, setIsSelected] = useState<boolean>(false);
  const [isOpen, { open, close }] = useDisclosure(false);

  useEffect(() => {
    const onSelected = () => {
      setIsSelected(true);
    };
    const onDeselected = () => {
      setIsSelected(false);
    };
    editor.on("component:selected", onSelected);
    editor.on("component:deselected", onDeselected);
    const isSelected = editor.getSelected();
    if (isSelected) {
      setIsSelected(true);
    }
    return () => {
      editor.off("component:selected", onSelected);
      editor.off("component:deselected", onDeselected);
    };
  }, [editor]);

  return (
    <Dialog open={isOpen} onOpenChange={(o) => (o ? open() : close())}>
      <DialogTrigger asChild>
        <Button size={"icon-sm"} variant={"ghost"} disabled={!isSelected}>
          <PlusIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <UserBlocksDialog
          onSubmit={() => {
            close();
          }}
        />
      </DialogContent>
    </Dialog>
  );
};
