"use client";

import { LoadingOverlay } from "@/components/refine-ui/layout/loading-overlay";
import {
  useUpdate,
  useForm as useFormDispatch,
  useApiUrl,
} from "@refinedev/core";
// import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@repo/ui/components/ui/form";
import * as z from "zod";
import { Input } from "@repo/ui/components/ui/input";
import { Button } from "@repo/ui/components/ui/button";
import { useParams, useRouter } from "next/navigation";
import {
  EditView,
  EditViewHeader,
} from "@/components/refine-ui/views/edit-view";
import { Textarea } from "@repo/ui/components/ui/textarea";
import { AspectRatio } from "@repo/ui/components/ui/aspect-ratio";
import { useForm } from "react-hook-form";
import { useEffect, useMemo } from "react";
import { Media, Template } from "@/components/providers/payload-types";
import { PencilIcon } from "lucide-react";

const templateSchema = z.object({
  title: z.string(),
  description: z.string().optional(),
  slug: z.string().readonly(),
});

type TemplateFormData = z.infer<typeof templateSchema>;

export default function TemplateEditPage() {
  const router = useRouter();
  const { id } = useParams();
  const apiUrl = useApiUrl();

  const {
    onFinish,
    formLoading,
    mutation: { isPending, mutate },
    query,
  } = useFormDispatch<TemplateFormData>({
    redirect: "show",
    resource: "templates",
    action: "edit",
    id: id as string,
  });

  const defaultValues = query?.data?.data as unknown as Template;
  const thumbnailUrl = useMemo(() => {
    const serverOrigin = new URL(apiUrl).origin;
    if (!defaultValues || !defaultValues.thumbnailAsset) {
      return undefined;
    }
    const thumbnailUrl = (
      (defaultValues.thumbnailAsset || {}) as unknown as Media
    ).url;
    return `${serverOrigin}${thumbnailUrl}`;
  }, [defaultValues]);

  const form = useForm<TemplateFormData>({
    resolver: zodResolver(templateSchema),
    defaultValues: {
      title: "",
      slug: "",
      description: "",
    },
  });

  const handleSubmit = (values: TemplateFormData) => {
    console.log("Submit", values);
    onFinish({
      values: {
        title: values.title,
        slug: values.slug,
        description: values.description,
      },
    });
  };

  useEffect(() => {
    if (form.formState.isDirty) return;
    if (!defaultValues) return;
    console.log(defaultValues);
    form.setValue("title", defaultValues.title || "");
    form.setValue("slug", defaultValues.slug || "");
    form.setValue("description", defaultValues.description || "");
  }, [defaultValues]);

  return (
    <EditView>
      <EditViewHeader />
      <LoadingOverlay loading={formLoading || isPending}>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="px-4 flex flex-row-reverse gap-5"
          >
            <div className="w-full max-w-sm flex flex-col gap-2">
              <FormLabel>Template Preview</FormLabel>
              <AspectRatio
                style={{
                  backgroundImage: "var(--srg-bg-checker)",
                }}
              >
                <img
                  className="size-full object-contain rounded-sm border"
                  src={
                    thumbnailUrl ||
                    "https://placehold.co/384x480?text=No+preview+yet"
                  }
                />
                <Button
                  type="button"
                  size={"icon"}
                  className="absolute bottom-4 right-4"
                  onClick={() => {
                    router.push(`/templates/editor/${defaultValues.slug}`);
                  }}
                >
                  <PencilIcon />
                </Button>
              </AspectRatio>
            </div>

            <div className="flex flex-col grow gap-5">
              <FormField
                control={form.control}
                name="title"
                render={({ field }) => {
                  return (
                    <FormItem>
                      <FormLabel>Title</FormLabel>
                      <FormControl>
                        <Input
                          placeholder="Enter your template title"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />

              <FormField
                control={form.control}
                name="slug"
                render={({ field }) => {
                  return (
                    <FormItem>
                      <FormLabel>
                        Slug
                        <FormDescription>(readonly)</FormDescription>
                      </FormLabel>
                      <FormControl>
                        <Input
                          readOnly={true}
                          placeholder="Enter your template slug"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => {
                  return (
                    <FormItem>
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea
                          placeholder="Enter your template title"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  );
                }}
              />

              <div className="flex justify-end space-x-2">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? "Updating..." : "Update Template"}
                </Button>
              </div>
            </div>
          </form>
        </Form>
      </LoadingOverlay>
    </EditView>
  );
}
