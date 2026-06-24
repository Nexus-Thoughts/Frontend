import { withSupabase } from "@supabase/server"

export default {
  fetch: withSupabase({ allow: "user" }, async (req, ctx) => {
    // ctx.supabase is RLS-scoped to the user's JWT
    const { data, error } = await ctx.supabase.from("todos").select()
    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }
    return Response.json(data)
  }),
}
