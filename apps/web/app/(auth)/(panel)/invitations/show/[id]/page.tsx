"use client";

import { useShow } from "@refinedev/core";

type ICategory = {
  id: string;
  label: string;
};

export default function CategoryShow() {
  // `categories` resource and the `id` will be inferred from the route.
  // Because we've defined `/categories/show/:id` as the `show` action of the `categories` resource.
  const {
    result: category,
    query: { isLoading },
  } = useShow<ICategory>();

  return (
    <div>
      <h1>{category?.label}</h1>
    </div>
  );
}
