import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const slug = url.searchParams.get("slug") ?? "";
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(slug)) {
    return new Response("Código QR no válido", { status: 400, headers });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } }
  );

  const { data: qr, error } = await supabase
    .from("qr_codes")
    .select("id,destination_url")
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();

  if (error || !qr) return new Response("QR no encontrado o desactivado", { status: 404, headers });

  // Validación adicional del destino antes de redirigir.
  let destination: URL;
  try {
    destination = new URL(qr.destination_url);
    if (!["http:", "https:"].includes(destination.protocol)) throw new Error("Invalid protocol");
  } catch {
    return new Response("Destino no válido", { status: 400, headers });
  }

  // No se almacena la dirección IP del visitante.
  await supabase.from("scan_events").insert({
    qr_code_id: qr.id,
    user_agent: req.headers.get("user-agent")?.slice(0, 500) ?? null,
    referer: req.headers.get("referer")?.slice(0, 1000) ?? null
  });

  return Response.redirect(destination.toString(), 302);
});
