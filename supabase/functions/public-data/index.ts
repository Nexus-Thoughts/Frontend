import { withSupabase } from "@supabase/server"

export default {
  fetch: withSupabase({ allow: "always" }, async (req, ctx) => {
    return Response.json({ message: "This is public data!" })
  }),
}
