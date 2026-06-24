import { withSupabase } from "@supabase/server"

export default {
  fetch: withSupabase({ allow: "secret" }, async (req, ctx) => {
    // ctx.supabaseAdmin bypasses RLS
    const { data, error } = await ctx.supabaseAdmin.from("todos").select()
    if (error) {
      return Response.json({ error: error.message }, { status: 500 })
    }
    return Response.json({ message: "Admin fetch successful", data })
  }),
}
