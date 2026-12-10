// Reference CRUD pattern: server component reads, server actions write, RLS enforces ownership.
// Copy this file when you add your real domain tables.
import { Suspense } from "react";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

async function addItem(formData: FormData) {
  "use server";
  const title = String(formData.get("title") ?? "").trim();
  if (!title) return;
  const supabase = await createClient();
  const { error } = await supabase.from("items").insert({ title });
  if (error) throw new Error(error.message);
  revalidatePath("/protected/items");
}

async function deleteItem(formData: FormData) {
  "use server";
  const supabase = await createClient();
  const { error } = await supabase
    .from("items")
    .delete()
    .eq("id", String(formData.get("id")));
  if (error) throw new Error(error.message);
  revalidatePath("/protected/items");
}

async function ItemsList() {
  const supabase = await createClient();
  const { data: items, error } = await supabase
    .from("items")
    .select("id, title, created_at")
    .order("created_at", { ascending: false });

  return (
    <>
      {error && <p className="text-sm text-red-500">{error.message}</p>}

      <ul className="flex flex-col gap-2">
        {items?.map((item) => (
          <li
            key={item.id}
            className="flex items-center justify-between rounded border p-3"
          >
            <span>{item.title}</span>
            <form action={deleteItem}>
              <input type="hidden" name="id" value={item.id} />
              <Button type="submit" variant="ghost" size="sm">
                Delete
              </Button>
            </form>
          </li>
        ))}
        {items?.length === 0 && (
          <li className="text-sm text-muted-foreground">No items yet.</li>
        )}
      </ul>
    </>
  );
}

export default function ItemsPage() {
  return (
    <div className="flex w-full max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Items</h1>

      <form action={addItem} className="flex gap-2">
        <Input name="title" placeholder="New item…" required />
        <Button type="submit">Add</Button>
      </form>

      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <ItemsList />
      </Suspense>
    </div>
  );
}
