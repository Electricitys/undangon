import { useDisclosure } from "@repo/editor/hooks/use-disclosure";
import { Button } from "@repo/ui/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@repo/ui/components/ui/dialog";
import { Field, FieldLabel } from "@repo/ui/components/ui/field";
import { Input } from "@repo/ui/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/ui/select";
import { PencilIcon, PlusIcon } from "lucide-react";
import { FC } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import z from "zod";

const schema = z.object({
  name: z.string().min(1),
  type: z.string().min(1),
});

export const DataSourceItemEditField: FC<{
  name: string;
  type: string;
  onSubmit: (data: { name: string; type: string }) => void;
}> = ({ name, type, onSubmit }) => {
  const [isOpen, { open, close }] = useDisclosure(false);

  const form = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: name,
      type: type,
    },
  });

  const handleSubmit = (data: { name: string; type: string }) => {
    console.log("submit", data);
    onSubmit(data);
    close();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(v) => (!v ? close() : open())}>
      <DialogTrigger asChild>
        <Button variant={"ghost"} size={"icon-sm"}>
          <PencilIcon />
        </Button>
      </DialogTrigger>

      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Field</DialogTitle>
          <DialogDescription>
            Reconfigure the field you want to edit.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(handleSubmit)}>
          <div className="flex flex-col gap-4">
            <Field data-invalid={form.formState.errors.name}>
              <FieldLabel htmlFor="form-name">Name</FieldLabel>
              <Input id="form-name" {...form.register("name")} />
            </Field>
            <Field data-invalid={form.formState.errors.type}>
              <FieldLabel htmlFor="form-type">Type</FieldLabel>
              <Select
                value={form.getValues("type")}
                onValueChange={(v) => form.setValue("type", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="string">String</SelectItem>
                  <SelectItem value="number">Number</SelectItem>
                  <SelectItem value="color">Color</SelectItem>
                  <SelectItem value="image">Image</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </div>
          <DialogFooter className="mt-4">
            <DialogClose asChild>
              <Button type="button" variant={"ghost"}>
                Close
              </Button>
            </DialogClose>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
